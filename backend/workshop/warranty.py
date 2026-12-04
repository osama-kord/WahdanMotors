"""الضمان وخدمة ما بعد البيع: مدة ضمان على بند أو قطعة، بداية ونهاية، ربط شكوى جديدة بأمر شغل سابق،
معرفة هل الإصلاح الجديد مغطى، وقرار قبول أو رفض مطالبة الضمان بسبب."""
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status, views
from rest_framework.response import Response

from audit import logger as audit
from audit.models import AuditLog
from common.permissions import IsAdminUser, IsStaffUser

from .models import Warranty, WarrantyClaim, WorkOrder


def err(msg):
    return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)


class WarrantySerializer(serializers.ModelSerializer):
    work_order_number = serializers.CharField(source='work_order.number', read_only=True)
    customer_name = serializers.CharField(source='work_order.customer.name', read_only=True)
    vehicle_label = serializers.CharField(source='work_order.vehicle.label', read_only=True, default='')
    active = serializers.SerializerMethodField()
    days_left = serializers.SerializerMethodField()

    class Meta:
        model = Warranty
        fields = ['id', 'work_order', 'work_order_number', 'customer_name', 'vehicle_label', 'description',
                  'days', 'start_date', 'end_date', 'notes', 'active', 'days_left']
        read_only_fields = ['id', 'work_order', 'description', 'days', 'start_date']

    def get_active(self, obj):
        return obj.active_on()

    def get_days_left(self, obj):
        return max((obj.end_date - timezone.localdate()).days, 0)

    def validate_end_date(self, value):
        inst = self.instance
        if inst and value < inst.start_date:
            raise serializers.ValidationError('نهاية الضمان قبل بدايته')
        return value


class ClaimSerializer(serializers.ModelSerializer):
    decision_label = serializers.CharField(source='get_decision_display', read_only=True)
    warranty_description = serializers.CharField(source='warranty.description', read_only=True)
    origin_number = serializers.CharField(source='warranty.work_order.number', read_only=True)
    work_order_number = serializers.CharField(source='work_order.number', read_only=True)
    decided_by_name = serializers.CharField(source='decided_by.username', read_only=True, default='')

    class Meta:
        model = WarrantyClaim
        fields = ['id', 'work_order', 'work_order_number', 'warranty', 'warranty_description', 'origin_number',
                  'complaint', 'within_warranty', 'decision', 'decision_label', 'reason', 'decided_by_name',
                  'decided_at', 'created_at']


class WarrantyListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = WarrantySerializer
    pagination_class = None

    def get_queryset(self):
        qs = Warranty.objects.select_related('work_order__customer', 'work_order__vehicle')
        p = self.request.query_params
        if p.get('work_order'):
            qs = qs.filter(work_order_id=p['work_order'])
        if p.get('vehicle'):
            qs = qs.filter(work_order__vehicle_id=p['vehicle'])
        if p.get('customer'):
            qs = qs.filter(work_order__customer_id=p['customer'])
        today = timezone.localdate()
        if p.get('active') == '1':
            qs = qs.filter(start_date__lte=today, end_date__gte=today)
        if p.get('active') == '0':
            qs = qs.exclude(start_date__lte=today, end_date__gte=today)
        return qs


class WarrantyDetailView(generics.RetrieveUpdateAPIView):
    serializer_class = WarrantySerializer
    queryset = Warranty.objects.select_related('work_order__customer', 'work_order__vehicle')

    def get_permissions(self):
        return [IsAdminUser()] if self.request.method in ('PATCH', 'PUT') else [IsStaffUser()]

    def perform_update(self, serializer):
        before = {'end_date': str(serializer.instance.end_date), 'notes': serializer.instance.notes}
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.WARRANTY_UPDATE, obj, f'{obj.work_order.number}: {obj.description}',
                  object_type='warranty', before=before,
                  after={'end_date': str(obj.end_date), 'notes': obj.notes})


def coverage(wo):
    """هل أمر الشغل ده مغطى بضمان؟ بنبص على ضمانات أمر الشغل الأصلي ساعة فتح الشكوى."""
    origin = wo.origin_work_order
    if origin is None:
        return {'origin': None, 'covered': False, 'status': 'no_origin',
                'message': 'مفيش أمر شغل سابق مربوط بالشكوى دي.', 'warranties': []}
    ref = timezone.localdate(wo.opened_at)
    rows = []
    for w in origin.warranties.all():
        rows.append({'id': w.id, 'description': w.description, 'start_date': str(w.start_date),
                     'end_date': str(w.end_date), 'active': w.start_date <= ref <= w.end_date})
    claims = list(wo.warranty_claims.all())
    accepted = any(c.decision == 'accepted' for c in claims)
    in_warranty = any(r['active'] for r in rows)
    if not rows:
        msg = 'أمر الشغل السابق ملوش ضمان مسجّل.'
    elif accepted:
        msg = 'مطالبة الضمان اتقبلت: الإصلاح ده مغطى.'
    elif in_warranty:
        msg = 'فيه ضمان ساري وقت الشكوى. سجّل مطالبة ضمان عشان المدير يقرر.'
    else:
        msg = 'الضمان انتهى قبل الشكوى دي.'
    return {'origin': {'id': origin.id, 'number': origin.number}, 'reference_date': str(ref),
            'covered': accepted, 'in_warranty_period': in_warranty,
            'status': 'covered' if accepted else ('in_period' if in_warranty else 'not_covered'),
            'message': msg, 'warranties': rows, 'claims': ClaimSerializer(claims, many=True).data}


class WorkOrderWarrantyView(views.APIView):
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        wo = get_object_or_404(WorkOrder.objects.select_related('origin_work_order'), pk=pk)
        own = WarrantySerializer(wo.warranties.all(), many=True).data
        return Response({**coverage(wo), 'own_warranties': own})


class LinkOriginView(views.APIView):
    """ربط شكوى جديدة (أمر شغل) بأمر شغل سابق لنفس العميل."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        wo = get_object_or_404(WorkOrder, pk=pk)
        if wo.status in (WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED):
            return err('أمر الشغل ده مقفول.')
        raw = request.data.get('origin')
        before = {'origin': wo.origin_work_order.number if wo.origin_work_order_id else None}
        if raw in (None, '', 0):
            if wo.warranty_claims.exists():
                return err('عليه مطالبة ضمان، مينفعش تفصله عن الأمر الأصلي.')
            wo.origin_work_order = None
        else:
            origin = WorkOrder.objects.filter(pk=raw).first()
            if origin is None:
                return err('أمر الشغل الأصلي مش موجود.')
            if origin.pk == wo.pk:
                return err('مينفعش تربط الأمر بنفسه.')
            if origin.customer_id != wo.customer_id:
                return err('الأمر الأصلي لازم يكون لنفس العميل.')
            if origin.status != WorkOrder.Status.DELIVERED:
                return err('الأمر الأصلي لازم يكون اتسلّم (الضمان بيبدأ من التسليم).')
            if origin.opened_at > wo.opened_at:
                return err('الأمر الأصلي لازم يكون أقدم من الشكوى الجديدة.')
            if wo.warranty_claims.exclude(warranty__work_order=origin).exists():
                return err('فيه مطالبة ضمان على أمر أصلي تاني.')
            wo.origin_work_order = origin
        wo.save(update_fields=['origin_work_order'])
        audit.log(request, AuditLog.Action.WARRANTY_LINK, wo, wo.number, object_type='workorder', before=before,
                  after={'origin': wo.origin_work_order.number if wo.origin_work_order_id else None})
        wo = WorkOrder.objects.select_related('origin_work_order').get(pk=wo.pk)
        return Response(coverage(wo))


class ClaimCreateView(views.APIView):
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        wo = get_object_or_404(WorkOrder.objects.select_related('origin_work_order'), pk=pk)
        if wo.origin_work_order_id is None:
            return err('اربط الشكوى بأمر الشغل السابق الأول.')
        if wo.status == WorkOrder.Status.CANCELLED:
            return err('أمر الشغل ده ملغي.')
        warranty = wo.origin_work_order.warranties.filter(pk=request.data.get('warranty')).first()
        if warranty is None:
            return err('الضمان ده مش تابع لأمر الشغل الأصلي.')
        if wo.warranty_claims.filter(warranty=warranty).exclude(decision='rejected').exists():
            return err('فيه مطالبة على الضمان ده بالفعل.')
        ref = timezone.localdate(wo.opened_at)
        claim = WarrantyClaim.objects.create(
            work_order=wo, warranty=warranty, complaint=str(request.data.get('complaint') or '')[:1000],
            within_warranty=warranty.start_date <= ref <= warranty.end_date, created_by=request.user)
        audit.log(request, AuditLog.Action.WARRANTY_CLAIM, claim, f'{wo.number} ← {warranty.work_order.number}',
                  object_type='warrantyclaim',
                  after={'warranty': warranty.description, 'within_warranty': claim.within_warranty})
        return Response(ClaimSerializer(claim).data, status=status.HTTP_201_CREATED)


class ClaimListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = ClaimSerializer
    pagination_class = None

    def get_queryset(self):
        qs = WarrantyClaim.objects.select_related('work_order', 'warranty__work_order', 'decided_by')
        if self.request.query_params.get('decision'):
            qs = qs.filter(decision=self.request.query_params['decision'])
        return qs


class ClaimDecideView(views.APIView):
    """قرار المدير: مقبول أو مرفوض. الرفض لازم سبب. قبول مطالبة خارج مدة الضمان لازم سبب (استثناء)."""
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        claim = get_object_or_404(WarrantyClaim.objects.select_related('work_order', 'warranty__work_order'), pk=pk)
        decision = request.data.get('decision')
        if decision not in ('accepted', 'rejected'):
            return err('القرار لازم يكون مقبول أو مرفوض.')
        reason = str(request.data.get('reason') or '').strip()
        if decision == 'rejected' and not reason:
            return err('اكتب سبب الرفض.')
        if decision == 'accepted' and not claim.within_warranty and not reason:
            return err('الضمان كان منتهي وقت الشكوى. اكتب سبب القبول (استثناء).')
        if claim.decision != 'pending':
            return err('اتقرر في المطالبة دي قبل كده.')
        if claim.work_order.status == WorkOrder.Status.CANCELLED:
            return err('أمر الشغل ملغي.')
        before = {'decision': claim.decision}
        claim.decision, claim.reason = decision, reason
        claim.decided_by, claim.decided_at = request.user, timezone.now()
        claim.save()
        audit.log(request, AuditLog.Action.WARRANTY_DECISION, claim, claim.work_order.number,
                  object_type='warrantyclaim', before=before,
                  after={'decision': decision, 'reason': reason, 'within_warranty': claim.within_warranty})
        return Response(ClaimSerializer(claim).data)
