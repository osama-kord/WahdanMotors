"""الفنيون والمهام ومراجعة الجودة: سجل فنيين، إسناد مهمة لفني أو أكتر مع فني مسؤول،
وقت بداية ونهاية، متابعة المتأخر، إنتاجية الفني، ومراجعة جودة قبل التسليم."""
from datetime import timedelta

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics, serializers, status, views
from rest_framework.response import Response

from audit import logger as audit
from audit.models import AuditLog
from common.i18n import BilingualMessages, tr
from common.permissions import IsAdminUser, IsStaffUser

from .models import QualityReview, Technician, WorkOrder, WorkTask

OPEN_TASK = (WorkTask.Status.PENDING, WorkTask.Status.IN_PROGRESS)
CLOSED_WO = (WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED)


def open_task_count(work_order):
    return work_order.tasks.filter(status__in=OPEN_TASK).count()


def latest_review(work_order):
    return work_order.quality_reviews.order_by('-reviewed_at', '-id').first()


# ---------------------------------------------------------------- serializers

class TechnicianSerializer(serializers.ModelSerializer, BilingualMessages):
    specialty_label = serializers.CharField(source='get_specialty_display', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    open_tasks = serializers.SerializerMethodField()
    overdue_tasks = serializers.SerializerMethodField()

    class Meta:
        model = Technician
        fields = ['id', 'name', 'phone', 'specialty', 'specialty_label', 'status', 'status_label',
                  'notes', 'open_tasks', 'overdue_tasks', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_name(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError(
                self.msg('اسم الفني مطلوب', 'The technician name is required'))
        dup = Technician.objects.filter(name__iexact=value)
        if self.instance:
            dup = dup.exclude(pk=self.instance.pk)
        if dup.exists():
            raise serializers.ValidationError(
                self.msg('فيه فني بنفس الاسم ده', 'A technician with that name already exists'))
        return value

    def get_open_tasks(self, obj):
        return obj.tasks.filter(status__in=OPEN_TASK).count()

    def get_overdue_tasks(self, obj):
        return obj.tasks.filter(status__in=OPEN_TASK, due_at__lt=timezone.now()).count()


def _tech_brief(t):
    return {'id': t.id, 'name': t.name} if t else None


class TaskSerializer(serializers.ModelSerializer, BilingualMessages):
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    work_order_number = serializers.CharField(source='work_order.number', read_only=True)
    vehicle_label = serializers.SerializerMethodField()
    assignee_list = serializers.SerializerMethodField()
    responsible_name = serializers.CharField(source='responsible.name', read_only=True, default='')
    is_overdue = serializers.BooleanField(read_only=True)
    duration_minutes = serializers.SerializerMethodField()
    assignees = serializers.PrimaryKeyRelatedField(many=True, queryset=Technician.objects.all(), required=False)

    class Meta:
        model = WorkTask
        fields = ['id', 'work_order', 'work_order_number', 'vehicle_label', 'title', 'notes',
                  'assignees', 'assignee_list', 'responsible', 'responsible_name', 'status',
                  'status_label', 'due_at', 'started_at', 'finished_at', 'is_overdue',
                  'duration_minutes', 'created_at']
        read_only_fields = ['id', 'work_order', 'status', 'started_at', 'finished_at', 'created_at']

    def get_vehicle_label(self, obj):
        return obj.work_order.vehicle.label if obj.work_order.vehicle else ''

    def get_assignee_list(self, obj):
        return [_tech_brief(t) for t in obj.assignees.all()]

    def get_duration_minutes(self, obj):
        if obj.started_at and obj.finished_at:
            return int((obj.finished_at - obj.started_at).total_seconds() // 60)
        return None

    def validate_title(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError(
                self.msg('اسم المهمة مطلوب', 'The task name is required'))
        return value

    def validate(self, attrs):
        assignees = attrs.get('assignees')
        responsible = attrs.get('responsible', serializers.empty)
        current = list(self.instance.assignees.all()) if self.instance else []
        final_assignees = list(assignees) if assignees is not None else current
        final_resp = (responsible if responsible is not serializers.empty
                      else (self.instance.responsible if self.instance else None))
        # الفني اللي بيتضاف لازم يكون شغال (مش في أجازة ولا موقوف)
        for t in final_assignees:
            if t not in current and t.status != Technician.Status.ACTIVE:
                raise serializers.ValidationError({'assignees': self.msg(
                    f'الفني {t.name} مش شغال دلوقتي', f'Technician {t.name} is not active')})
        if final_resp is not None:
            if final_resp not in final_assignees:
                if final_resp.status != Technician.Status.ACTIVE and (not self.instance or final_resp != self.instance.responsible):
                    raise serializers.ValidationError({'responsible': self.msg(
                        f'الفني {final_resp.name} مش شغال دلوقتي',
                        f'Technician {final_resp.name} is not active')})
                final_assignees.append(final_resp)
                attrs['assignees'] = final_assignees
        elif final_assignees and responsible is serializers.empty and not (self.instance and self.instance.responsible):
            # أول واحد في المسندين هو المسؤول لو محدش اتحدد
            attrs['responsible'] = final_assignees[0]
        return attrs


class QualityReviewSerializer(serializers.ModelSerializer):
    result_label = serializers.CharField(source='get_result_display', read_only=True)
    reviewer_name = serializers.CharField(source='reviewer.username', read_only=True, default='')

    class Meta:
        model = QualityReview
        fields = ['id', 'work_order', 'result', 'result_label', 'notes', 'reviewer_name', 'reviewed_at']
        read_only_fields = ['id', 'work_order', 'reviewed_at']


# ---------------------------------------------------------------- technicians

class TechnicianListCreateView(generics.ListCreateAPIView):
    serializer_class = TechnicianSerializer
    pagination_class = None
    queryset = Technician.objects.all()

    def get_permissions(self):
        return [IsStaffUser()] if self.request.method == 'GET' else [IsAdminUser()]

    def get_queryset(self):
        qs = Technician.objects.all()
        st = self.request.query_params.get('status')
        if st in Technician.Status.values:
            qs = qs.filter(status=st)
        return qs

    def perform_create(self, serializer):
        t = serializer.save()
        audit.log(self.request, AuditLog.Action.TECHNICIAN_SAVE, t, t.name,
                  after={'status': t.status, 'specialty': t.specialty})


class TechnicianDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TechnicianSerializer
    queryset = Technician.objects.all()

    def get_permissions(self):
        return [IsStaffUser()] if self.request.method == 'GET' else [IsAdminUser()]

    def perform_update(self, serializer):
        before = {'status': serializer.instance.status, 'specialty': serializer.instance.specialty}
        t = serializer.save()
        audit.log(self.request, AuditLog.Action.TECHNICIAN_SAVE, t, t.name, before=before,
                  after={'status': t.status, 'specialty': t.specialty})

    def destroy(self, request, *args, **kwargs):
        t = self.get_object()
        if t.tasks.exists() or t.work_orders.exists() or t.responsible_tasks.exists():
            return Response({'detail': tr(
                request,
                'الفني ده عليه مهام أو أوامر شغل، فمينفعش يتمسح. غيّر حالته لـ«مش شغال» بدل كده.',
                'This technician has tasks or work orders, so they cannot be deleted. Set them to '
                '“not working” instead.')},
                            status=status.HTTP_400_BAD_REQUEST)
        info = dict(object_type='technician', object_id=t.pk)
        label = t.name
        t.delete()
        audit.log(request, AuditLog.Action.DELETE, t, label, before={'label': label}, **info)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- tasks

def _task_qs():
    return (WorkTask.objects.select_related('work_order', 'work_order__vehicle', 'responsible')
            .prefetch_related('assignees'))


class TaskListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = TaskSerializer
    pagination_class = None

    def get_queryset(self):
        qs = _task_qs()
        p = self.request.query_params
        if p.get('work_order'):
            qs = qs.filter(work_order_id=p['work_order'])
        if p.get('technician'):
            qs = qs.filter(assignees__id=p['technician']).distinct()
        if p.get('status') in WorkTask.Status.values:
            qs = qs.filter(status=p['status'])
        if p.get('overdue') == '1':
            qs = qs.filter(status__in=OPEN_TASK, due_at__lt=timezone.now())
        if p.get('open') == '1':
            qs = qs.filter(status__in=OPEN_TASK)
        return qs.order_by('due_at', 'id')


class WorkOrderTaskCreateView(views.APIView):
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        wo = get_object_or_404(WorkOrder, pk=pk)
        if wo.status in CLOSED_WO:
            return Response({'detail': tr(
                request,
                'أمر الشغل ده اتقفل (اتسلّم أو اتلغى)، مينفعش تتضاف عليه مهام.',
                'This work order is closed (delivered or cancelled), so tasks cannot be added to it.')},
                            status=status.HTTP_400_BAD_REQUEST)
        ser = TaskSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            assignees = ser.validated_data.pop('assignees', [])
            task = WorkTask.objects.create(work_order=wo, created_by=request.user, **ser.validated_data)
            task.assignees.set(assignees)
        audit.log(request, AuditLog.Action.TASK_CREATE, task, f'{wo.number}: {task.title}',
                  after={'assignees': [t.name for t in assignees],
                         'responsible': task.responsible.name if task.responsible else ''})
        return Response(TaskSerializer(_task_qs().get(pk=task.pk)).data, status=status.HTTP_201_CREATED)


class TaskDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TaskSerializer

    def get_permissions(self):
        return [IsAdminUser()] if self.request.method == 'DELETE' else [IsStaffUser()]

    def get_queryset(self):
        return _task_qs()

    def update(self, request, *args, **kwargs):
        task = self.get_object()
        if task.status in (WorkTask.Status.DONE, WorkTask.Status.CANCELLED):
            return Response({'detail': tr(request, 'المهمة دي خلصت أو اتلغت، مينفعش تتعدل.',
                                          'This task is done or cancelled, so it cannot be edited.')},
                            status=status.HTTP_400_BAD_REQUEST)
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        before = {'assignees': [t.name for t in serializer.instance.assignees.all()],
                  'responsible': serializer.instance.responsible.name if serializer.instance.responsible else ''}
        task = serializer.save()
        after = {'assignees': [t.name for t in task.assignees.all()],
                 'responsible': task.responsible.name if task.responsible else ''}
        if before != after:
            audit.log(self.request, AuditLog.Action.TASK_ASSIGN, task, f'{task.work_order.number}: {task.title}',
                      before=before, after=after)

    def destroy(self, request, *args, **kwargs):
        task = self.get_object()
        label = f'{task.work_order.number}: {task.title}'
        info = dict(object_type='worktask', object_id=task.pk)
        task.delete()
        audit.log(request, AuditLog.Action.DELETE, task, label, before={'label': label}, **info)
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskStatusView(views.APIView):
    """بداية ونهاية الشغل: pending ← in_progress ← done، أو إلغاء. إعادة فتح مهمة خلصت للمدير بس."""
    permission_classes = [IsStaffUser]
    ALLOWED = {
        WorkTask.Status.PENDING: (WorkTask.Status.IN_PROGRESS, WorkTask.Status.CANCELLED),
        WorkTask.Status.IN_PROGRESS: (WorkTask.Status.DONE, WorkTask.Status.CANCELLED),
        WorkTask.Status.DONE: (WorkTask.Status.IN_PROGRESS,),
        WorkTask.Status.CANCELLED: (),
    }

    def post(self, request, pk):
        task = get_object_or_404(_task_qs(), pk=pk)
        new = request.data.get('status')
        if new not in WorkTask.Status.values:
            return Response({'detail': tr(request, 'الحالة مش صحيحة', 'Invalid status')},
                            status=status.HTTP_400_BAD_REQUEST)
        if new not in self.ALLOWED[task.status]:
            return Response({'detail': tr(
                request,
                f'مينفعش تنقل المهمة من «{task.get_status_display()}» إلى «{WorkTask.Status(new).label}».',
                f'The task cannot move from «{task.get_status_display()}» to '
                f'«{WorkTask.Status(new).label}».')},
                            status=status.HTTP_400_BAD_REQUEST)
        if task.status == WorkTask.Status.DONE and not request.user.is_superuser:
            return Response({'detail': tr(request, IsAdminUser.message_ar, IsAdminUser.message_en)},
                            status=status.HTTP_403_FORBIDDEN)
        if new == WorkTask.Status.IN_PROGRESS and task.status == WorkTask.Status.PENDING:
            if task.responsible_id is None:
                return Response({'detail': tr(
                    request,
                    'حدد الفني المسؤول الأول قبل ما تبدأ المهمة.',
                    'Pick the responsible technician before starting the task.')},
                    status=status.HTTP_400_BAD_REQUEST)
            if task.work_order.status in CLOSED_WO:
                return Response({'detail': tr(request, 'أمر الشغل اتقفل.', 'The work order is closed.')},
                                status=status.HTTP_400_BAD_REQUEST)
        before = {'status': task.status}
        now = timezone.now()
        if new == WorkTask.Status.IN_PROGRESS:
            if task.status == WorkTask.Status.PENDING:
                task.started_at = now
            task.finished_at = None
        elif new == WorkTask.Status.DONE:
            if task.started_at is None:
                task.started_at = now
            task.finished_at = now
        task.status = new
        task.save()
        audit.log(request, AuditLog.Action.TASK_STATUS, task, f'{task.work_order.number}: {task.title}',
                  before=before, after={'status': new})
        return Response(TaskSerializer(task).data)


# ---------------------------------------------------------------- quality

class QualityReviewView(views.APIView):
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        wo = get_object_or_404(WorkOrder, pk=pk)
        return Response(QualityReviewSerializer(wo.quality_reviews.all(), many=True).data)

    def post(self, request, pk):
        wo = get_object_or_404(WorkOrder, pk=pk)
        if wo.status in CLOSED_WO:
            return Response({'detail': tr(
                request,
                'أمر الشغل ده اتقفل، مينفعش تتسجل عليه مراجعة جودة.',
                'This work order is closed, so a quality review cannot be recorded on it.')},
                status=status.HTTP_400_BAD_REQUEST)
        ser = QualityReviewSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        result = ser.validated_data['result']
        notes = (ser.validated_data.get('notes') or '').strip()
        if result == QualityReview.Result.FAIL and not notes:
            return Response({'detail': tr(request, 'اكتب سبب الرفض في الملاحظات.',
                                          'Write the reason for the rejection in the notes.')},
                            status=status.HTTP_400_BAD_REQUEST)
        if result == QualityReview.Result.PASS:
            n = open_task_count(wo)
            if n:
                return Response({'detail': tr(
                    request,
                    f'فيه {n} مهمة لسه مخلصتش. اقفلها الأول قبل مراجعة الجودة.',
                    f'{n} task(s) are not finished. Close them first before the quality review.')},
                                status=status.HTTP_400_BAD_REQUEST)
        review = QualityReview.objects.create(work_order=wo, result=result, notes=notes, reviewer=request.user)
        audit.log(request, AuditLog.Action.QUALITY_REVIEW, review, wo.number,
                  after={'result': result, 'notes': notes[:200]}, object_type='workorder', object_id=wo.pk)
        return Response(QualityReviewSerializer(review).data, status=status.HTTP_201_CREATED)


# ---------------------------------------------------------------- productivity

class ProductivityView(views.APIView):
    """إنتاجية كل فني في فترة: مهام خلصت، متوسط وقت التنفيذ، الالتزام بالمواعيد، والمتأخر دلوقتي."""
    permission_classes = [IsAdminUser]

    def get(self, request):
        today = timezone.localdate()
        start = parse_date(request.query_params.get('from') or '') or (today - timedelta(days=30))
        end = parse_date(request.query_params.get('to') or '') or today
        if start > end:
            return Response({'detail': tr(request, 'تاريخ البداية بعد النهاية',
                                          'The start date is after the end date')},
                            status=status.HTTP_400_BAD_REQUEST)
        tz = timezone.get_current_timezone()
        lo = timezone.make_aware(timezone.datetime.combine(start, timezone.datetime.min.time()), tz)
        hi = timezone.make_aware(timezone.datetime.combine(end + timedelta(days=1), timezone.datetime.min.time()), tz)
        now = timezone.now()
        rows = []
        for t in Technician.objects.all():
            done = list(t.tasks.filter(status=WorkTask.Status.DONE, finished_at__gte=lo, finished_at__lt=hi))
            mins = [int((x.finished_at - x.started_at).total_seconds() // 60) for x in done if x.started_at]
            with_due = [x for x in done if x.due_at]
            on_time = sum(1 for x in with_due if x.finished_at <= x.due_at)
            rows.append({
                'id': t.id, 'name': t.name, 'specialty_label': t.get_specialty_display(),
                'status': t.status, 'status_label': t.get_status_display(),
                'tasks_done': len(done),
                'total_minutes': sum(mins),
                'avg_minutes': round(sum(mins) / len(mins)) if mins else None,
                'on_time': on_time, 'late': len(with_due) - on_time,
                'on_time_pct': round(on_time * 100 / len(with_due)) if with_due else None,
                'open_tasks': t.tasks.filter(status__in=OPEN_TASK).count(),
                'overdue_tasks': t.tasks.filter(status__in=OPEN_TASK, due_at__lt=now).count(),
            })
        rows.sort(key=lambda r: (-r['tasks_done'], r['name']))
        return Response({'from': str(start), 'to': str(end), 'technicians': rows,
                         'overdue_total': WorkTask.objects.filter(status__in=OPEN_TASK, due_at__lt=now).count()})
