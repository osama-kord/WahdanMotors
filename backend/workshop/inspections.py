"""الفحص والتشخيص: قوائم فحص حسب نوع العربية، حالة كل بند وخطورته، صور وملاحظات،
تقرير يتشارك مع العميل، وتوثيق حالة العربية عند الاستلام والتسليم."""
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status, views
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from audit import logger as audit
from audit.mixins import AuditDeleteMixin
from audit.models import AuditLog
from common.i18n import BilingualMessages, tr, ui_lang
from common.permissions import IsAdminUser, IsStaffUser
from services import storage

from .models import (SYSTEMS, Inspection, InspectionItem, InspectionPhoto, InspectionTemplate,
                     InspectionTemplateItem, Vehicle, VehicleType, WorkOrder)

def locked(request):
    return tr(request, 'الفحص ده اتقفل. اطلب من المدير يعيد فتحه لو محتاج تعدّل.',
              'This inspection is completed. Ask the admin to reopen it if you need to change it.')
MAX_PHOTOS = 30

DEFAULT_ITEMS = {
    'engine': ['زيت المحرك ومستواه', 'تسريب زيت أو مياه', 'سير الكاتينة / التايمنج', 'البوجيهات', 'صوت المحرك وثباته', 'فلتر الهواء'],
    'gearbox': ['زيت الفتيس', 'تعشيق التروس / تغيير السرعات', 'الدبرياج', 'تسريب من الفتيس'],
    'suspension': ['مساعدين أمامي', 'مساعدين خلفي', 'مفاصل العفشة (ظفر وبلية)', 'جلب ومقصات', 'عمود التوازن', 'جريدة / دركسيون'],
    'brakes': ['تيل فرامل أمامي', 'تيل فرامل خلفي', 'أقراص / طنابير', 'زيت الفرامل', 'فرامل اليد'],
    'electrical': ['البطارية', 'الدينامو والمارش', 'الإضاءة', 'لمبات التحذير على الطبلون', 'الإشارات والكلاكس'],
    'ac': ['شغل التكييف وتبريده', 'كمبروسر التكييف', 'فلتر التكييف', 'غاز التكييف'],
    'tyres': ['كاوتش أمامي يمين وشمال', 'كاوتش خلفي يمين وشمال', 'ضغط الهواء', 'الاستبن', 'ظبط الزوايا / الترصيص'],
}
EXTRA = {
    VehicleType.SUV: {'suspension': ['نظام الدفع الرباعي']},
    VehicleType.PICKUP: {'suspension': ['مقصات الحمولة / الأوراق'], 'gearbox': ['الكردان']},
    VehicleType.VAN: {'suspension': ['أوراق الشاسيه'], 'ac': ['تكييف الركاب الخلفي']},
}


def seed_defaults():
    """بيعمل قوائم الفحص الافتراضية لو مش موجودة (بالاسم). بيرجّع عدد القوائم الجديدة."""
    created = 0
    for vt, label in VehicleType.choices:
        if vt == VehicleType.MOTORCYCLE:
            data = {'engine': ['زيت المحرك', 'السلسلة والسبروكت'], 'brakes': ['تيل الفرامل', 'زيت الفرامل'],
                    'electrical': ['البطارية', 'الإضاءة'], 'tyres': ['الكاوتش الأمامي', 'الكاوتش الخلفي'],
                    'suspension': ['الشوك الأمامي', 'المساعدين الخلفي']}
        else:
            data = {k: list(v) for k, v in DEFAULT_ITEMS.items()}
            for system, names in EXTRA.get(vt, {}).items():
                data[system] += names
        tpl, new = InspectionTemplate.objects.get_or_create(name=f'فحص شامل - {label}', vehicle_type=vt)
        if new:
            created += 1
            pos = 0
            for system, _ in SYSTEMS:
                for name in data.get(system, []):
                    InspectionTemplateItem.objects.create(template=tpl, system=system, name=name, position=pos)
                    pos += 1
    return created


# ---------------------------------------------------------------- serializers

class PhotoSerializer(serializers.ModelSerializer):
    class Meta:
        model = InspectionPhoto
        fields = ['id', 'item', 'url', 'thumb_url', 'caption', 'created_at']


class ItemSerializer(serializers.ModelSerializer):
    condition_label = serializers.CharField(source='get_condition_display', read_only=True)
    severity_label = serializers.CharField(source='get_severity_display', read_only=True)
    system_label = serializers.CharField(source='get_system_display', read_only=True)
    photos = PhotoSerializer(many=True, read_only=True)

    class Meta:
        model = InspectionItem
        fields = ['id', 'system', 'system_label', 'name', 'position', 'condition', 'condition_label',
                  'severity', 'severity_label', 'notes', 'photos']
        read_only_fields = ['id']


class InspectionSerializer(serializers.ModelSerializer, BilingualMessages):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True)
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default='')
    stage_label = serializers.CharField(source='get_stage_display', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    fuel_label = serializers.CharField(source='get_fuel_level_display', read_only=True)
    template_name = serializers.CharField(source='template.name', read_only=True, default='')
    items = ItemSerializer(many=True, read_only=True)
    photos = serializers.SerializerMethodField()
    counts = serializers.SerializerMethodField()

    class Meta:
        model = Inspection
        fields = ['id', 'number', 'public_token', 'work_order', 'work_order_number', 'vehicle',
                  'vehicle_label', 'customer', 'customer_name', 'customer_phone', 'template', 'template_name', 'stage',
                  'stage_label', 'status', 'status_label', 'mileage', 'fuel_level', 'fuel_label',
                  'warning_lights', 'exterior_notes', 'belongings', 'summary', 'inspector', 'shared_at',
                  'completed_at', 'created_by', 'created_at', 'items', 'photos', 'counts']
        read_only_fields = ['id', 'number', 'public_token', 'customer', 'status', 'shared_at',
                            'completed_at', 'created_by', 'created_at']

    def get_photos(self, obj):  # الصور العامة (مش مربوطة ببند)
        return PhotoSerializer([p for p in obj.photos.all() if p.item_id is None], many=True).data

    def get_counts(self, obj):
        return obj.fault_counts()

    def validate(self, attrs):
        vehicle = attrs.get('vehicle') or (self.instance.vehicle if self.instance else None)
        wo = attrs.get('work_order', self.instance.work_order if self.instance else None)
        if self.instance and 'vehicle' in attrs and attrs['vehicle'] != self.instance.vehicle:
            raise serializers.ValidationError(
                {'vehicle': self.msg('مينفعش تغيّر العربية بعد بدء الفحص.',
                                     'The vehicle cannot be changed once the inspection started.')})
        if wo and vehicle and wo.vehicle_id and wo.vehicle_id != vehicle.id:
            raise serializers.ValidationError(
                {'work_order': self.msg('أمر الشغل ده على عربية تانية.',
                                        'That work order is for a different vehicle.')})
        if wo and vehicle and wo.customer_id != vehicle.customer_id:
            raise serializers.ValidationError(
                {'work_order': self.msg('أمر الشغل ده لعميل تاني.',
                                        'That work order is for a different customer.')})
        return attrs


class ListSerializer(InspectionSerializer):
    class Meta(InspectionSerializer.Meta):
        fields = [f for f in InspectionSerializer.Meta.fields if f not in ('items', 'photos')]


class TemplateItemSerializer(serializers.ModelSerializer):
    system_label = serializers.CharField(source='get_system_display', read_only=True)

    class Meta:
        model = InspectionTemplateItem
        fields = ['id', 'system', 'system_label', 'name', 'position', 'is_active']


class TemplateSerializer(serializers.ModelSerializer):
    items = TemplateItemSerializer(many=True, read_only=True)
    vehicle_type_label = serializers.CharField(source='get_vehicle_type_display', read_only=True)

    class Meta:
        model = InspectionTemplate
        fields = ['id', 'name', 'vehicle_type', 'vehicle_type_label', 'is_active', 'items']


# ---------------------------------------------------------------- templates (قراءة للموظفين، تعديل للمدير)

class TemplateListCreateView(generics.ListCreateAPIView):
    serializer_class = TemplateSerializer
    queryset = InspectionTemplate.objects.prefetch_related('items')
    pagination_class = None

    def get_permissions(self):
        return [IsAdminUser()] if self.request.method == 'POST' else [IsStaffUser()]


class TemplateDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TemplateSerializer
    queryset = InspectionTemplate.objects.prefetch_related('items')

    def get_permissions(self):
        return [IsStaffUser()] if self.request.method == 'GET' else [IsAdminUser()]

    def audit_label(self, obj):
        return obj.name


class TemplateItemCreateView(generics.CreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = TemplateItemSerializer

    def perform_create(self, serializer):
        tpl = get_object_or_404(InspectionTemplate, pk=self.kwargs['pk'])
        last = tpl.items.order_by('-position').first()
        serializer.save(template=tpl, position=(last.position + 1) if last else 0)


class TemplateItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = TemplateItemSerializer
    lookup_url_kwarg = 'item_id'

    def get_queryset(self):
        return InspectionTemplateItem.objects.filter(template_id=self.kwargs['pk'])


class TemplateSeedView(views.APIView):
    permission_classes = [IsAdminUser]

    def post(self, request):
        return Response({'created': seed_defaults()})


# ---------------------------------------------------------------- inspections

INS_QS = (Inspection.objects.select_related('customer', 'vehicle', 'work_order', 'template')
          .prefetch_related('items__photos', 'photos'))


def _get(pk):
    return get_object_or_404(INS_QS, pk=pk)


def _locked(ins, request):
    if ins.status == Inspection.Status.COMPLETED:
        return Response({'detail': locked(request)}, status=status.HTTP_400_BAD_REQUEST)
    return None


class InspectionListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    pagination_class = None

    def get_serializer_class(self):
        return InspectionSerializer if self.request.method == 'POST' else ListSerializer

    def get_queryset(self):
        qs = INS_QS.all()
        p = self.request.query_params
        for key, field in (('vehicle', 'vehicle_id'), ('work_order', 'work_order_id'),
                           ('customer', 'customer_id'), ('stage', 'stage'), ('status', 'status')):
            if p.get(key):
                qs = qs.filter(**{field: p[key]})
        s = p.get('search', '').strip()
        if s:
            from django.db.models import Q
            qs = qs.filter(Q(number__icontains=s) | Q(customer__name__icontains=s) |
                           Q(vehicle__plate_number__icontains=s))
        return qs

    @transaction.atomic
    def perform_create(self, serializer):
        v = serializer.validated_data['vehicle']
        wo = serializer.validated_data.get('work_order')
        extra = {}
        if serializer.validated_data.get('mileage') is None:
            extra['mileage'] = (wo.mileage_in if wo and wo.mileage_in else v.mileage)
        tpl = serializer.validated_data.get('template')
        stage = serializer.validated_data.get('stage', Inspection.Stage.DIAGNOSIS)
        if tpl is None and stage == Inspection.Stage.DIAGNOSIS and not self.request.data.get('no_template'):
            # قاعدة جديدة مفيهاش قوائم: نحمّل الافتراضية بدل ما الفحص يطلع من غير بنود
            if not InspectionTemplate.objects.filter(is_active=True).exists():
                seed_defaults()
            tpl = (InspectionTemplate.objects.filter(is_active=True, vehicle_type=v.vehicle_type).first()
                   or InspectionTemplate.objects.filter(is_active=True, vehicle_type='').first()
                   or InspectionTemplate.objects.filter(is_active=True, vehicle_type='passenger').first())
        ins = serializer.save(customer=v.customer, template=tpl,
                              created_by=getattr(self.request.user, 'username', ''), **extra)
        if tpl:
            for ti in tpl.items.filter(is_active=True):
                InspectionItem.objects.create(inspection=ins, template_item=ti, system=ti.system,
                                              name=ti.name, position=ti.position)
        audit.log(self.request, AuditLog.Action.INSPECTION_CREATE, ins, ins.number,
                  after={'stage': ins.stage, 'vehicle': v.label, 'items': ins.items.count()})

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        response.data = InspectionSerializer(_get(response.data['id'])).data
        return response


class InspectionDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = InspectionSerializer
    queryset = INS_QS

    def get_permissions(self):
        return [IsAdminUser()] if self.request.method == 'DELETE' else [IsStaffUser()]

    def audit_label(self, obj):
        return obj.number

    def audit_before(self, obj):
        return {'status': obj.status, 'stage': obj.stage}

    def update(self, request, *args, **kwargs):
        blocked = _locked(self.get_object(), self.request)
        if blocked:
            return blocked
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        ins = self.get_object()
        if ins.status != Inspection.Status.DRAFT or ins.shared_at:
            return Response({'detail': tr(
                request,
                'مينفعش تحذف فحص اتقفل أو اتشارك مع العميل.',
                'An inspection that was completed or shared with the customer cannot be deleted.')},
                            status=status.HTTP_400_BAD_REQUEST)
        for p in ins.photos.all():
            storage.delete_image(p.public_id)
        return super().destroy(request, *args, **kwargs)


def _validate_item(item, data, lang='ar'):
    """الحالة والخطورة: العطل (متابعة/إصلاح) لازم له خطورة، والسليم من غير خطورة."""
    condition = data.get('condition', item.condition)
    severity = data.get('severity', item.severity)
    def t(ar, en):
        return en if lang == 'en' else ar

    if condition not in InspectionItem.Condition.values:
        return t('الحالة مش صحيحة', 'Invalid condition')
    if severity not in InspectionItem.Severity.values:
        return t('درجة الخطورة مش صحيحة', 'Invalid severity')
    if condition in ('follow_up', 'repair') and not severity:
        return t('حدد درجة الخطورة للعطل', 'Set the severity of the fault')
    return None


class InspectionItemCreateView(views.APIView):
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        ins = _get(pk)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        name = (request.data.get('name') or '').strip()
        system = request.data.get('system') or 'other'
        if not name:
            return Response({'detail': tr(request, 'اكتب اسم البند', 'Write the item name')},
                            status=status.HTTP_400_BAD_REQUEST)
        if system not in dict(SYSTEMS):
            return Response({'detail': tr(request, 'المنظومة مش صحيحة', 'Invalid system')},
                            status=status.HTTP_400_BAD_REQUEST)
        last = ins.items.order_by('-position').first()
        item = InspectionItem.objects.create(inspection=ins, system=system, name=name[:120],
                                             position=(last.position + 1) if last else 0)
        return Response(ItemSerializer(item).data, status=status.HTTP_201_CREATED)


class InspectionItemDetailView(views.APIView):
    permission_classes = [IsStaffUser]

    def _item(self, pk, item_id):
        ins = _get(pk)
        return ins, get_object_or_404(ins.items, pk=item_id)

    def patch(self, request, pk, item_id):
        ins, item = self._item(pk, item_id)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        err = _validate_item(item, request.data, ui_lang(request))
        if err:
            return Response({'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        for f in ('condition', 'severity', 'notes'):
            if f in request.data:
                setattr(item, f, request.data[f] or '')
        if item.condition in ('ok', 'unchecked'):
            item.severity = ''
        item.save()
        return Response(ItemSerializer(item).data)

    def delete(self, request, pk, item_id):
        ins, item = self._item(pk, item_id)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        for p in item.photos.all():
            storage.delete_image(p.public_id)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InspectionPhotoCreateView(views.APIView):
    permission_classes = [IsStaffUser]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        ins = _get(pk)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        file = request.FILES.get('image')
        if file is None:
            return Response({'detail': tr(request, 'اختار صورة', 'Choose a photo')},
                            status=status.HTTP_400_BAD_REQUEST)
        item = None
        if request.data.get('item'):
            item = get_object_or_404(ins.items, pk=request.data['item'])
        if ins.photos.count() >= MAX_PHOTOS:
            return Response({'detail': tr(request,
                                          f'الحد الأقصى {MAX_PHOTOS} صورة للفحص الواحد',
                                          f'A maximum of {MAX_PHOTOS} photos per inspection')},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            stored = storage.upload_image(file, folder='wahdan-motors/inspections')
        except storage.StorageNotConfigured:
            return Response({'detail': tr(
                request,
                'رفع الصور لسه مش متفعّل. لازم نوصّل خدمة تخزين الصور الأول.',
                'Photo upload is not enabled yet. Photo storage has to be connected first.')},
                            status=status.HTTP_400_BAD_REQUEST)
        except storage.StorageError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        photo = InspectionPhoto.objects.create(
            inspection=ins, item=item, public_id=stored['public_id'], url=stored['url'],
            thumb_url=stored['thumb_url'], caption=(request.data.get('caption') or '')[:200])
        audit.log(request, AuditLog.Action.INSPECTION_PHOTO, ins, ins.number,
                  after={'added': photo.id, 'item': item.name if item else None})
        return Response(PhotoSerializer(photo).data, status=status.HTTP_201_CREATED)


class InspectionPhotoDetailView(views.APIView):
    permission_classes = [IsStaffUser]

    def delete(self, request, pk, photo_id):
        ins = _get(pk)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        photo = get_object_or_404(ins.photos, pk=photo_id)
        storage.delete_image(photo.public_id)
        audit.log(request, AuditLog.Action.INSPECTION_PHOTO, ins, ins.number,
                  before={'removed': photo.id, 'item': photo.item.name if photo.item else None})
        photo.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class InspectionCompleteView(views.APIView):
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        ins = _get(pk)
        blocked = _locked(ins, request)
        if blocked:
            return blocked
        pending = [i.name for i in ins.items.all() if i.condition == 'unchecked']
        if pending:
            return Response({'detail': tr(
                request,
                f'لسه {len(pending)} بند ما اتفحصش. افحصهم أو احذفهم الأول.',
                f'{len(pending)} item(s) are not checked yet. Check them or delete them first.')},
                            status=status.HTTP_400_BAD_REQUEST)
        ins.status = Inspection.Status.COMPLETED
        ins.completed_at = timezone.now()
        ins.save(update_fields=['status', 'completed_at'])
        audit.log(request, AuditLog.Action.INSPECTION_COMPLETE, ins, ins.number, before={'status': 'draft'},
                  after={'status': 'completed', **ins.fault_counts()})
        return Response(InspectionSerializer(_get(pk)).data)


class InspectionReopenView(views.APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        ins = _get(pk)
        if ins.status != Inspection.Status.COMPLETED:
            return Response({'detail': tr(request, 'الفحص لسه مفتوح.',
                                          'The inspection is still open.')},
                            status=status.HTTP_400_BAD_REQUEST)
        was_shared = bool(ins.shared_at)
        ins.status = Inspection.Status.DRAFT
        ins.completed_at = None
        ins.shared_at = None  # اللينك بيتقفل لحد ما الفحص يتقفل ويتشارك تاني
        ins.save(update_fields=['status', 'completed_at', 'shared_at'])
        audit.log(request, AuditLog.Action.INSPECTION_REOPEN, ins, ins.number,
                  before={'status': 'completed', 'shared': was_shared}, after={'status': 'draft'})
        return Response(InspectionSerializer(_get(pk)).data)


class InspectionShareView(views.APIView):
    """تعليم التقرير «متشارك»: ده اللي بيفتح لينك العميل. مفيش إرسال تلقائي."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        ins = _get(pk)
        if ins.status != Inspection.Status.COMPLETED:
            return Response({'detail': tr(
                request,
                'اقفل الفحص الأول قبل ما تشارك التقرير.',
                'Complete the inspection first before sharing the report.')},
                            status=status.HTTP_400_BAD_REQUEST)
        first = ins.shared_at is None
        if first:
            ins.shared_at = timezone.now()
            ins.save(update_fields=['shared_at'])
        audit.log(request, AuditLog.Action.INSPECTION_SHARE, ins, ins.number, after={'first_share': first})
        return Response(InspectionSerializer(_get(pk)).data)


# ---------------------------------------------------------------- public report

class PublicInspectionView(views.APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request, token):
        ins = get_object_or_404(INS_QS, public_token=token, shared_at__isnull=False,
                                status=Inspection.Status.COMPLETED)
        groups = []
        for key, label in SYSTEMS:
            items = [i for i in ins.items.all() if i.system == key]
            if items:
                groups.append({'system': key, 'label': label, 'items': [{
                    'name': i.name, 'condition': i.condition, 'condition_label': i.get_condition_display(),
                    'severity': i.severity, 'severity_label': i.get_severity_display(), 'notes': i.notes,
                    'photos': [{'url': p.url, 'thumb_url': p.thumb_url, 'caption': p.caption}
                               for p in i.photos.all()],
                } for i in items]})
        return Response({
            'number': ins.number, 'stage': ins.stage, 'stage_label': ins.get_stage_display(),
            'customer_name': ins.customer.name, 'vehicle_label': ins.vehicle.label,
            'work_order_number': ins.work_order.number if ins.work_order else '',
            'date': (ins.completed_at or ins.created_at).date().isoformat(), 'mileage': ins.mileage,
            'fuel_label': ins.get_fuel_level_display(), 'warning_lights': ins.warning_lights,
            'exterior_notes': ins.exterior_notes, 'belongings': ins.belongings, 'summary': ins.summary,
            'inspector': ins.inspector, 'counts': ins.fault_counts(), 'groups': groups,
            'photos': [{'url': p.url, 'thumb_url': p.thumb_url, 'caption': p.caption}
                       for p in ins.photos.all() if p.item_id is None],
        })
