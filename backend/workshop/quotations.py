"""المقايسات وموافقات العملاء: إنشاء، بنود (أجرة / قطع)، إرسال، قرار العميل لكل بند،
نسخة جديدة، وتنفيذ البنود المعتمدة على أمر الشغل."""
from decimal import Decimal

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers, status, views
from rest_framework.response import Response

from audit import logger as audit
from audit.mixins import AuditDeleteMixin
from audit.models import AuditLog
from common.i18n import BilingualMessages, apply_field_errors, tr
from common.permissions import IsAdminUser, IsStaffUser
from customers.models import Customer

from .models import (Part, PartUsage, Quotation, QuotationLine, Vehicle, WorkOrder,
                     WorkOrderItem)

OPEN_WO = ('draft', 'open', 'in_progress', 'waiting_parts')


def active_quotation(work_order):
    """المقايسة الحالية لأمر الشغل (آخر نسخة مش قديمة)، أو None."""
    if work_order is None:
        return None
    return (work_order.quotations.exclude(status=Quotation.Status.SUPERSEDED)
            .order_by('-version', '-id').first())


def quotation_label(q):
    return f'{q.number} v{q.version}'


# ---------------------------------------------------------------- serializers

class QuotationLineSerializer(serializers.ModelSerializer, BilingualMessages):
    FIELD_ERRORS = {
        'quantity': {
            'min_value': ('الكمية لازم تكون أكبر من صفر', 'The quantity must be greater than zero'),
            'invalid': ('الكمية لازم تكون رقم', 'The quantity must be a number'),
        },
        'unit_price': {
            'min_value': ('السعر مينفعش يكون بالسالب', 'The price cannot be negative'),
            'invalid': ('السعر لازم يكون رقم', 'The price must be a number'),
        },
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        apply_field_errors(self, self.FIELD_ERRORS)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    kind_label = serializers.CharField(source='get_kind_display', read_only=True)
    decision_label = serializers.CharField(source='get_decision_display', read_only=True)
    decided_via_label = serializers.CharField(source='get_decided_via_display', read_only=True)
    part_name = serializers.CharField(source='part.name_ar', read_only=True, default='')
    part_stock = serializers.IntegerField(source='part.stock_qty', read_only=True, default=None)
    consumed = serializers.SerializerMethodField()

    class Meta:
        model = QuotationLine
        fields = ['id', 'quotation', 'kind', 'kind_label', 'part', 'part_name', 'part_stock',
                  'description', 'details', 'quantity', 'unit_price', 'total', 'decision',
                  'decision_label', 'decided_at', 'decided_via', 'decided_via_label',
                  'decided_by', 'decision_note', 'consumed']
        read_only_fields = ['id', 'quotation', 'decision', 'decided_at', 'decided_via',
                            'decided_by', 'decision_note']
        extra_kwargs = {
            'quantity': {'min_value': Decimal('0.01'), 'error_messages': {
                'min_value': 'الكمية لازم تكون أكبر من صفر', 'invalid': 'الكمية لازم تكون رقم'}},
            'unit_price': {'min_value': 0, 'error_messages': {
                'min_value': 'السعر مينفعش يكون بالسالب', 'invalid': 'السعر لازم يكون رقم'}},
            'description': {'required': False, 'allow_blank': True},
        }

    def get_consumed(self, obj):
        return obj.consumed

    def validate(self, attrs):
        inst = self.instance
        kind = attrs.get('kind', inst.kind if inst else QuotationLine.Kind.LABOR)
        part = attrs.get('part', inst.part if inst else None)
        qty = attrs.get('quantity', inst.quantity if inst else Decimal('1'))
        if kind == QuotationLine.Kind.PART:
            if part is None:
                raise serializers.ValidationError(
                    {'part': self.msg('اختار قطعة الغيار من المخزن', 'Pick the part from stock')})
            if not part.is_active:
                raise serializers.ValidationError(
                    {'part': self.msg('القطعة دي مش متاحة', 'This part is not active')})
            if Decimal(qty) != Decimal(qty).to_integral_value():
                raise serializers.ValidationError(
                    {'quantity': self.msg('كمية القطع لازم تكون رقم صحيح',
                                          'A part quantity must be a whole number')})
            if 'unit_price' not in attrs and (inst is None or inst.part_id != part.id):
                attrs['unit_price'] = part.sale_price
            if not attrs.get('description') and not (inst and inst.description):
                attrs['description'] = part.name_ar
        else:
            attrs['part'] = None
            if not (attrs.get('description') or (inst and inst.description)):
                raise serializers.ValidationError(
                    {'description': self.msg('وصف الأجرة مطلوب', 'A description of the labour is required')})
        return attrs


class QuotationSerializer(serializers.ModelSerializer, BilingualMessages):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default='')
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    lines = QuotationLineSerializer(many=True, read_only=True)
    labor_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    parts_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    approved_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    pending_count = serializers.IntegerField(read_only=True)
    label = serializers.SerializerMethodField()
    invoices = serializers.SerializerMethodField()
    is_latest = serializers.SerializerMethodField()
    unapplied_approved = serializers.SerializerMethodField()

    class Meta:
        model = Quotation
        fields = ['id', 'number', 'version', 'label', 'public_token', 'customer', 'customer_name',
                  'customer_phone', 'vehicle', 'vehicle_label', 'work_order', 'work_order_number',
                  'status', 'status_label', 'notes', 'sent_at', 'decided_at', 'created_by',
                  'created_at', 'lines', 'labor_total', 'parts_total', 'total', 'approved_total',
                  'pending_count', 'invoices', 'is_latest', 'unapplied_approved']
        read_only_fields = ['id', 'number', 'version', 'public_token', 'status', 'sent_at',
                            'decided_at', 'created_by', 'created_at']
        extra_kwargs = {'customer': {'required': False}}

    def get_label(self, obj):
        return quotation_label(obj)

    def get_invoices(self, obj):
        return [{'id': i.id, 'number': i.number, 'status': i.status} for i in obj.invoices.all()]

    def get_is_latest(self, obj):
        return obj.status != Quotation.Status.SUPERSEDED

    def get_unapplied_approved(self, obj):
        return sum(1 for l in obj.lines.all() if l.decision == 'approved' and not l.consumed)

    def validate(self, attrs):
        inst = self.instance
        wo = attrs.get('work_order', inst.work_order if inst else None)
        customer = attrs.get('customer', inst.customer if inst else None)
        vehicle = attrs.get('vehicle', inst.vehicle if inst else None)
        if wo is not None:
            if customer is None:
                customer = wo.customer
                attrs['customer'] = customer
            if vehicle is None and wo.vehicle_id and 'vehicle' not in attrs:
                vehicle = wo.vehicle
                attrs['vehicle'] = vehicle
            if wo.customer_id != customer.id:
                raise serializers.ValidationError(
                    {'work_order': self.msg('أمر الشغل ده بتاع عميل تاني',
                                            'That work order belongs to a different customer')})
            if wo.status in ('delivered', 'cancelled'):
                raise serializers.ValidationError(
                    {'work_order': self.msg('أمر الشغل ده اتسلّم أو اتلغى، فمينفعش تتعمل له مقايسة',
                                            'That work order was delivered or cancelled, so a '
                                            'quotation cannot be made for it')})
            other = wo.quotations.exclude(status=Quotation.Status.SUPERSEDED)
            if inst is not None:
                other = other.exclude(number=inst.number)
            if other.exists():
                raise serializers.ValidationError({
                    'work_order': self.msg(
                        'أمر الشغل ده عليه مقايسة بالفعل. عدّلها أو اعمل لها نسخة جديدة.',
                        'That work order already has a quotation. Edit it or create a new version.')})
        if customer is None:
            raise serializers.ValidationError(
            {'customer': self.msg('العميل مطلوب', 'The customer is required')})
        if vehicle is not None and vehicle.customer_id != customer.id:
            raise serializers.ValidationError(
            {'vehicle': self.msg('العربية دي مش بتاعة العميل ده',
                                 'That vehicle does not belong to this customer')})
        return attrs


# ---------------------------------------------------------------- staff views

QUOTE_QS = (Quotation.objects.select_related('customer', 'vehicle', 'work_order')
            .prefetch_related('lines__part', 'lines__work_order_item', 'lines__part_usage', 'invoices'))

def locked(request):
    return tr(request,
              'المقايسة دي اتبعتت للعميل فمينفعش تتعدل. اعمل نسخة جديدة منها وعدّل فيها '
              'والعميل يوافق على النسخة الجديدة.',
              'This quotation was sent to the customer, so it cannot be edited. Create a new '
              'version of it, edit that one, and the customer approves the new version.')


class QuotationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = QuotationSerializer
    pagination_class = None

    def get_queryset(self):
        qs = QUOTE_QS.all()
        p = self.request.query_params
        if p.get('status') in Quotation.Status.values:
            qs = qs.filter(status=p['status'])
        elif p.get('all') != '1':
            qs = qs.exclude(status=Quotation.Status.SUPERSEDED)
        if p.get('customer'):
            qs = qs.filter(customer_id=p['customer'])
        if p.get('work_order'):
            qs = qs.filter(work_order_id=p['work_order'])
        search = p.get('search', '').strip()
        if search:
            from django.db.models import Q
            qs = qs.filter(Q(number__icontains=search) | Q(customer__name__icontains=search) |
                           Q(customer__phone__icontains=search) | Q(vehicle__plate_number__icontains=search))
        return qs

    def perform_create(self, serializer):
        q = serializer.save(created_by=getattr(self.request.user, 'username', ''))
        audit.log(self.request, AuditLog.Action.QUOTATION_CREATE, q, quotation_label(q),
                  after={'customer': q.customer.name, 'work_order': q.work_order.number if q.work_order else None})


class QuotationDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    serializer_class = QuotationSerializer
    queryset = QUOTE_QS

    def get_permissions(self):
        # الحذف للمدير بس
        return [IsAdminUser()] if self.request.method == 'DELETE' else [IsStaffUser()]

    def audit_label(self, obj):
        return quotation_label(obj)

    def audit_before(self, obj):
        return {'status': obj.status, 'total': str(obj.total)}

    def update(self, request, *args, **kwargs):
        q = self.get_object()
        if q.status == Quotation.Status.SUPERSEDED:
            return Response({'detail': tr(request, 'دي نسخة قديمة من المقايسة، مينفعش تتعدل.',
                                          'This is an old version of the quotation, so it cannot be '
                                          'edited.')},
                            status=status.HTTP_400_BAD_REQUEST)
        if q.status != Quotation.Status.DRAFT and any(k not in ('work_order',) for k in request.data):
            return Response({'detail': locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        q = self.get_object()
        if q.status != Quotation.Status.DRAFT:
            return Response({'detail': tr(
                request,
                'مينفعش تحذف مقايسة اتبعتت للعميل. اعمل نسخة جديدة بدل الحذف.',
                'A quotation sent to the customer cannot be deleted. Create a new version '
                'instead.')},
                            status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)


def _get_quote(pk):
    return get_object_or_404(QUOTE_QS, pk=pk)


class QuotationLineListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = QuotationLineSerializer
    pagination_class = None

    def get_queryset(self):
        return QuotationLine.objects.filter(quotation_id=self.kwargs['pk']).select_related('part')

    def create(self, request, *args, **kwargs):
        q = _get_quote(self.kwargs['pk'])
        if q.status != Quotation.Status.DRAFT:
            return Response({'detail': locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        serializer.save(quotation_id=self.kwargs['pk'])


class QuotationLineDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = QuotationLineSerializer
    lookup_url_kwarg = 'line_id'

    def get_queryset(self):
        return QuotationLine.objects.filter(quotation_id=self.kwargs['pk']).select_related('part', 'quotation')

    def audit_label(self, obj):
        return f'{quotation_label(obj.quotation)}: {obj.description}'

    def audit_before(self, obj):
        return {'quantity': str(obj.quantity), 'unit_price': str(obj.unit_price), 'kind': obj.kind}

    def _guard(self):
        request = self.request
        line = self.get_object()
        if line.quotation.status != Quotation.Status.DRAFT:
            return Response({'detail': locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        if line.consumed:
            return Response({'detail': tr(
                request,
                'البند ده اتنفّذ على أمر الشغل بالفعل (موافقة العميل عليه متسجلة)، '
                'فمينفعش يتعدل أو يتحذف.',
                'This line was already applied to the work order (the customer approval is on '
                'record), so it cannot be edited or deleted.')}, status=status.HTTP_400_BAD_REQUEST)
        return None

    def update(self, request, *args, **kwargs):
        blocked = self._guard()
        if blocked:
            return blocked
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        blocked = self._guard()
        if blocked:
            return blocked
        return super().destroy(request, *args, **kwargs)


class QuotationSendView(views.APIView):
    """تعليم المقايسة «مرسلة للعميل». مفيش إرسال تلقائي، الورشة بتبعت اللينك بنفسها."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        q = _get_quote(pk)
        if q.status != Quotation.Status.DRAFT:
            return Response({'detail': tr(request, 'المقايسة دي اتبعتت قبل كده.',
                                          'This quotation was already sent.')},
                            status=status.HTTP_400_BAD_REQUEST)
        if not q.lines.exists():
            return Response({'detail': tr(request,
                                          'المقايسة فاضية. ضيف بند واحد على الأقل قبل الإرسال.',
                                          'The quotation is empty. Add at least one line before '
                                          'sending.')},
                            status=status.HTTP_400_BAD_REQUEST)
        q.status = Quotation.Status.SENT
        q.sent_at = timezone.now()
        q.save(update_fields=['status', 'sent_at'])
        audit.log(request, AuditLog.Action.QUOTATION_SEND, q, quotation_label(q),
                  before={'status': 'draft'}, after={'status': 'sent', 'total': str(q.total)})
        return Response(QuotationSerializer(_get_quote(pk)).data)


def apply_decision(request, line, decision, channel, note='', by=''):
    """تسجيل قرار العميل على بند، مع السجل. بيرجّع رسالة خطأ أو None."""
    q = line.quotation
    if q.status == Quotation.Status.DRAFT:
        return tr(request, 'المقايسة لسه مسودة ومتبعتتش للعميل.',
                  'The quotation is still a draft and was not sent to the customer.')
    if q.status == Quotation.Status.SUPERSEDED:
        return tr(request, 'دي نسخة قديمة من المقايسة. القرار بيتسجل على النسخة الأحدث.',
                  'This is an old version of the quotation. The decision is recorded on the '
                  'latest version.')
    if line.consumed:
        return tr(request, 'البند ده اتنفّذ على أمر الشغل بالفعل، فقراره مينفعش يتغيّر.',
                  'This line was already applied to the work order, so its decision cannot change.')
    before = {'decision': line.decision, 'decided_at': line.decided_at.isoformat() if line.decided_at else None}
    line.decision = decision
    if decision == QuotationLine.Decision.PENDING:
        line.decided_at, line.decided_via, line.decided_by, line.decision_note = None, '', '', ''
    else:
        line.decided_at, line.decided_via, line.decided_by, line.decision_note = (
            timezone.now(), channel, by, (note or '')[:300])
    line.save()
    q.decided_at = timezone.now()
    q.save(update_fields=['decided_at'])
    q.refresh_status()
    audit.log(request, AuditLog.Action.QUOTATION_DECISION, line, f'{quotation_label(q)}: {line.description}',
              before=before, after={'decision': decision, 'via': channel, 'note': line.decision_note,
                                    'decided_at': line.decided_at.isoformat() if line.decided_at else None},
              object_type='quotationline')
    return None


class QuotationLineDecisionView(views.APIView):
    """موظف بيسجّل قرار العميل على بند (تليفون / شخصيًا / واتساب)."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk, line_id):
        line = get_object_or_404(QuotationLine.objects.select_related('quotation'),
                                 pk=line_id, quotation_id=pk)
        decision = request.data.get('decision')
        if decision not in QuotationLine.Decision.values:
            return Response({'detail': tr(
                request,
                'القرار لازم يكون موافق أو مرفوض (أو في الانتظار للتراجع).',
                'The decision must be approve or reject (or pending, to undo).')},
                            status=status.HTTP_400_BAD_REQUEST)
        channel = request.data.get('channel')
        staff_channels = [c for c in QuotationLine.Channel.values if c != 'link']
        if decision != 'pending' and channel not in staff_channels:
            return Response({'detail': tr(
                request,
                'لازم تحدد العميل وافق إزاي: شخصيًا أو تليفون أو واتساب.',
                'Say how the customer decided: in person, by phone or on WhatsApp.')},
                            status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            err = apply_decision(request, line, decision, channel or '', request.data.get('note', ''),
                                 by=getattr(request.user, 'username', ''))
        if err:
            return Response({'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        return Response(QuotationSerializer(_get_quote(pk)).data)


class QuotationReviseView(views.APIView):
    """نسخة جديدة: القديمة بتبقى «نسخة قديمة» والجديدة مسودة. البنود المنفّذة بتتنقل مقفولة،
    والباقي بيرجع في الانتظار لحد ما العميل يوافق على النسخة الجديدة."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        with transaction.atomic():
            old = _get_quote(pk)
            if old.status == Quotation.Status.SUPERSEDED:
                return Response({'detail': tr(
                    request,
                    'دي نسخة قديمة. اعمل النسخة الجديدة من آخر نسخة.',
                    'This is an old version. Create the new version from the latest one.')},
                                status=status.HTTP_400_BAD_REQUEST)
            if old.status == Quotation.Status.DRAFT:
                return Response({'detail': tr(request, 'المقايسة لسه مسودة، عدّلها مباشرة.',
                                              'The quotation is still a draft, edit it directly.')},
                                status=status.HTTP_400_BAD_REQUEST)
            new = Quotation.objects.create(
                number=old.number, version=old.version + 1, customer=old.customer, vehicle=old.vehicle,
                work_order=old.work_order, notes=old.notes, status=Quotation.Status.DRAFT,
                created_by=getattr(request.user, 'username', ''))
            for line in old.lines.all():
                if line.consumed:
                    copy = QuotationLine.objects.create(
                        quotation=new, kind=line.kind, part=line.part, description=line.description,
                        details=line.details, quantity=line.quantity, unit_price=line.unit_price,
                        decision=line.decision, decided_at=line.decided_at, decided_via=line.decided_via,
                        decided_by=line.decided_by, decision_note=line.decision_note)
                    item = getattr(line, 'work_order_item', None)
                    usage = getattr(line, 'part_usage', None)
                    if item is not None:
                        WorkOrderItem.objects.filter(pk=item.pk).update(quotation_line=copy)
                    if usage is not None:
                        PartUsage.objects.filter(pk=usage.pk).update(quotation_line=copy)
                else:
                    QuotationLine.objects.create(
                        quotation=new, kind=line.kind, part=line.part, description=line.description,
                        details=line.details, quantity=line.quantity, unit_price=line.unit_price)
            old.status = Quotation.Status.SUPERSEDED
            old.save(update_fields=['status'])
            audit.log(request, AuditLog.Action.QUOTATION_REVISE, new, quotation_label(new),
                      before={'version': old.version, 'status': old.status},
                      after={'version': new.version, 'from': quotation_label(old)})
        return Response(QuotationSerializer(_get_quote(new.pk)).data, status=status.HTTP_201_CREATED)


class QuotationApplyView(views.APIView):
    """نفّذ البنود المعتمدة بس على أمر الشغل: الأجرة بنود، والقطع بتتصرف من المخزن.
    لو مفيش أمر شغل مربوط، بيتعمل واحد جديد من المقايسة."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        with transaction.atomic():
            q = _get_quote(pk)
            if q.status in (Quotation.Status.DRAFT, Quotation.Status.SUPERSEDED):
                return Response({'detail': tr(
                    request,
                    'المقايسة لازم تتبعت للعميل وتتعتمد الأول، وتكون آخر نسخة.',
                    'The quotation must be sent to the customer and approved first, and it must be '
                    'the latest version.')},
                                status=status.HTTP_400_BAD_REQUEST)
            lines = [l for l in q.lines.select_related('part') if l.decision == 'approved' and not l.consumed]
            if not lines:
                return Response({'detail': tr(request, 'مفيش بنود معتمدة لسه ماتنفّذتش.',
                                              'There are no approved lines left to apply.')},
                                status=status.HTTP_400_BAD_REQUEST)
            wo = q.work_order
            created_wo = False
            if wo is None:
                wo = WorkOrder.objects.create(
                    customer=q.customer, vehicle=q.vehicle, status=WorkOrder.Status.OPEN,
                    complaint=f'من المقايسة {quotation_label(q)}')
                q.work_order = wo
                q.save(update_fields=['work_order'])
                created_wo = True
            elif wo.status not in OPEN_WO:
                return Response({'detail': tr(
                    request,
                    'أمر الشغل ده خلص أو اتسلّم أو اتلغى، فمينفعش يتضاف عليه شغل. '
                    'اعمل أمر شغل جديد.',
                    'This work order is finished, delivered or cancelled, so no work can be added '
                    'to it. Create a new work order.')}, status=status.HTTP_400_BAD_REQUEST)
            stock_logs = []
            for line in lines:
                if line.kind == QuotationLine.Kind.LABOR:
                    WorkOrderItem.objects.create(
                        work_order=wo, description=line.description, quantity=line.quantity,
                        unit_price=line.unit_price, quotation_line=line)
                else:
                    part = Part.objects.select_for_update().get(pk=line.part_id)
                    qty = int(line.quantity)
                    if part.stock_qty < qty:
                        transaction.set_rollback(True)
                        return Response({'detail': tr(
                            request,
                            f'الرصيد المتاح من «{part.name_ar}» {part.stock_qty} فقط '
                            f'والمقايسة محتاجة {qty}. وفّر القطعة الأول.',
                            f'Only {part.stock_qty} of «{part.name_ar}» in stock and the quotation '
                            f'needs {qty}. Supply the part first.')},
                                        status=status.HTTP_400_BAD_REQUEST)
                    before = part.stock_qty
                    usage = PartUsage.objects.create(work_order=wo, part=part, quantity=qty,
                                                     unit_price=line.unit_price, quotation_line=line)
                    if usage.unit_price != line.unit_price:
                        usage.unit_price = line.unit_price
                        usage.save(update_fields=['unit_price'])
                    part.refresh_from_db(fields=['stock_qty'])
                    stock_logs.append((part, before, qty))
            for part, before, qty in stock_logs:
                audit.log(request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                          before={'stock_qty': before},
                          after={'stock_qty': part.stock_qty, 'kind': 'out', 'quantity': qty,
                                 'reason': f'صرف على أمر شغل {wo.number} من مقايسة {quotation_label(q)}'})
            audit.log(request, AuditLog.Action.QUOTATION_APPLY, q, quotation_label(q),
                      after={'work_order': wo.number, 'lines': len(lines), 'work_order_created': created_wo})
        data = QuotationSerializer(_get_quote(pk)).data
        data['work_order_created'] = created_wo
        return Response(data)


# ---------------------------------------------------------------- public (customer) views

class PublicQuotationView(views.APIView):
    """المقايسة للعميل بلينك عام: يشوف البنود ويوافق أو يرفض كل بند لوحده."""
    permission_classes = []
    authentication_classes = []

    def _get(self, token):
        q = get_object_or_404(
            Quotation.objects.select_related('customer', 'vehicle', 'work_order').prefetch_related('lines'),
            public_token=token)
        if q.status == Quotation.Status.DRAFT:
            return None
        return q

    def get(self, request, token):
        q = self._get(token)
        if q is None:
            return Response({'detail': 'المقايسة دي لسه مسودة ومتبعتتش للعميل'}, status=status.HTTP_404_NOT_FOUND)
        latest = None
        if q.status == Quotation.Status.SUPERSEDED:
            latest = (Quotation.objects.filter(number=q.number).exclude(status='draft')
                      .exclude(status='superseded').order_by('-version').first())
        return Response({
            'number': q.number, 'version': q.version, 'status': q.status,
            'status_label': q.get_status_display(),
            'superseded': q.status == Quotation.Status.SUPERSEDED,
            'latest_token': latest.public_token if latest else None,
            'sent_at': q.sent_at, 'customer_name': q.customer.name,
            'vehicle_label': q.vehicle.label if q.vehicle else '',
            'work_order_number': q.work_order.number if q.work_order else '',
            'notes': q.notes,
            'lines': [{
                'id': l.id, 'kind': l.kind, 'kind_label': l.get_kind_display(),
                'description': l.description, 'details': l.details,
                'quantity': str(l.quantity), 'unit_price': str(l.unit_price), 'total': str(l.total),
                'decision': l.decision, 'decision_label': l.get_decision_display(),
                'decided_at': l.decided_at,
            } for l in q.lines.all()],
            'labor_total': str(q.labor_total), 'parts_total': str(q.parts_total),
            'total': str(q.total), 'approved_total': str(q.approved_total),
            'can_decide': q.status != Quotation.Status.SUPERSEDED and q.pending_count > 0,
        })


class PublicQuotationDecideView(PublicQuotationView):
    """قرارات العميل من اللينك: [{line, decision}]. البند اللي اتقرر قبل كده مابيتغيّرش من هنا."""

    def post(self, request, token):
        q = self._get(token)
        if q is None:
            return Response({'detail': 'المقايسة دي لسه مسودة ومتبعتتش للعميل'}, status=status.HTTP_404_NOT_FOUND)
        if q.status == Quotation.Status.SUPERSEDED:
            return Response({'detail': 'دي نسخة قديمة من المقايسة. اطلب من الورشة اللينك الجديد.'},
                            status=status.HTTP_400_BAD_REQUEST)
        decisions = request.data.get('decisions')
        if not isinstance(decisions, list) or not decisions:
            return Response({'detail': 'اختار قرارك على بند واحد على الأقل.'}, status=status.HTTP_400_BAD_REQUEST)
        by_id = {l.id: l for l in q.lines.all()}
        todo = []
        for d in decisions:
            line = by_id.get(d.get('line')) if isinstance(d, dict) else None
            if line is None or d.get('decision') not in ('approved', 'rejected'):
                return Response({'detail': 'قرار غير صحيح.'}, status=status.HTTP_400_BAD_REQUEST)
            if line.decision != 'pending':
                return Response({'detail': f'قرارك على «{line.description}» اتسجل قبل كده. '
                                           'لو عايز تغيّره كلّم الورشة.'}, status=status.HTTP_400_BAD_REQUEST)
            todo.append((line, d['decision'], str(d.get('note', ''))))
        with transaction.atomic():
            for line, decision, note in todo:
                line.refresh_from_db()
                line.quotation = q
                err = apply_decision(request, line, decision, QuotationLine.Channel.LINK, note, by='العميل')
                if err:
                    transaction.set_rollback(True)
                    return Response({'detail': err}, status=status.HTTP_400_BAD_REQUEST)
        return self.get(request, token)
