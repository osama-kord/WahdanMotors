from decimal import Decimal

from django.utils import timezone
from rest_framework import serializers

from common.i18n import BilingualMessages, apply_field_errors

from .models import (Invoice, InvoiceLine, InvoicePayment, Part, PartUsage, StockMovement,
                     Vehicle, WorkOrder, WorkOrderItem)


class VehicleSerializer(serializers.ModelSerializer, BilingualMessages):
    FIELD_ERRORS = {
        'service_interval_months': {
            'invalid': ('فاصل الصيانة بالشهور لازم يكون رقم صحيح',
                        'The service interval in months must be a whole number'),
            'null': ('فاصل الصيانة بالشهور مطلوب', 'The service interval in months is required'),
            'min_value': ('فاصل الصيانة بالشهور لازم يكون بين 1 و 36',
                          'The service interval in months must be between 1 and 36'),
            'max_value': ('فاصل الصيانة بالشهور لازم يكون بين 1 و 36',
                          'The service interval in months must be between 1 and 36'),
        },
        'service_interval_km': {
            'invalid': ('فاصل الصيانة بالكيلومترات لازم يكون رقم صحيح',
                        'The service interval in km must be a whole number'),
            'null': ('فاصل الصيانة بالكيلومترات مطلوب', 'The service interval in km is required'),
            'min_value': ('فاصل الصيانة بالكيلومترات لازم يكون بين 1000 و 100000',
                          'The service interval in km must be between 1000 and 100000'),
            'max_value': ('فاصل الصيانة بالكيلومترات لازم يكون بين 1000 و 100000',
                          'The service interval in km must be between 1000 and 100000'),
        },
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        apply_field_errors(self, self.FIELD_ERRORS)
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    label = serializers.CharField(read_only=True)
    open_work_order = serializers.SerializerMethodField()
    service_due = serializers.SerializerMethodField()

    class Meta:
        model = Vehicle
        fields = ['id', 'customer', 'customer_name', 'label', 'make', 'model', 'year',
                  'plate_number', 'vin', 'color', 'mileage', 'last_service_mileage',
                  'next_maintenance_date', 'service_interval_months', 'service_interval_km',
                  'vehicle_type', 'notes', 'open_work_order', 'service_due',
                  'created_at']
        read_only_fields = ['id', 'created_at']
        extra_kwargs = {
            'service_interval_months': {'error_messages': {
                'invalid': 'فاصل الصيانة بالشهور لازم يكون رقم صحيح',
                'null': 'فاصل الصيانة بالشهور مطلوب',
                'min_value': 'فاصل الصيانة بالشهور لازم يكون بين 1 و 36',
                'max_value': 'فاصل الصيانة بالشهور لازم يكون بين 1 و 36',
            }},
            'service_interval_km': {'error_messages': {
                'invalid': 'فاصل الصيانة بالكيلومترات لازم يكون رقم صحيح',
                'null': 'فاصل الصيانة بالكيلومترات مطلوب',
                'min_value': 'فاصل الصيانة بالكيلومترات لازم يكون بين 1000 و 100000',
                'max_value': 'فاصل الصيانة بالكيلومترات لازم يكون بين 1000 و 100000',
            }},
        }

    INTERVAL_LIMITS = {
        'service_interval_months': (1, 36, 'فاصل الصيانة بالشهور', 'The service interval in months'),
        'service_interval_km': (1000, 100000, 'فاصل الصيانة بالكيلومترات',
                                'The service interval in km'),
    }

    def to_internal_value(self, data):
        # النص الفاضي بيتعامل زي null، وهو مرفوض: الفاصل مطلوب لكل عربية
        if hasattr(data, 'copy'):
            data = data.copy()
        for field in self.INTERVAL_LIMITS:
            if field in data and isinstance(data[field], str) and not data[field].strip():
                data[field] = None
        return super().to_internal_value(data)

    def _validate_interval(self, field, value):
        low, high, label, label_en = self.INTERVAL_LIMITS[field]
        if value is not None and not (low <= value <= high):
            raise serializers.ValidationError(self.msg(
                f'{label} لازم يكون بين {low} و {high}',
                f'{label_en} must be between {low} and {high}'))
        return value

    @staticmethod
    def _plate_key(value):
        return ''.join((value or '').split()).upper()

    def validate(self, attrs):
        attrs = super().validate(attrs)
        plate = attrs.get('plate_number')
        key = self._plate_key(plate)
        if key:
            others = Vehicle.objects.exclude(plate_number='').select_related('customer')
            if self.instance is not None:
                others = others.exclude(pk=self.instance.pk)
            existing = next((v for v in others if self._plate_key(v.plate_number) == key), None)
            confirmed = (self.initial_data or {}).get('confirm_duplicate') in (True, 1, '1', 'true', 'True', 'yes')
            if existing and not confirmed:
                raise serializers.ValidationError({
                    'plate_number': [self.msg(
                        f'اللوحة دي متسجلة بالفعل على {existing.make} {existing.model} '
                        f'للعميل "{existing.customer.name}" — متأكد إنك عايز عربية تانية بنفس اللوحة؟',
                        f'This plate is already registered on {existing.make} {existing.model} '
                        f'for customer "{existing.customer.name}" — are you sure you want another '
                        f'vehicle with the same plate?')],
                    'duplicate_vehicle': {'id': existing.id, 'customer': existing.customer.name},
                })
        return attrs

    def validate_service_interval_months(self, value):
        return self._validate_interval('service_interval_months', value)

    def validate_service_interval_km(self, value):
        return self._validate_interval('service_interval_km', value)

    def get_service_due(self, obj):
        """سبب استحقاق الصيانة: بالتاريخ و/أو بالكيلومترات، بفاصل العربية نفسها."""
        from datetime import timedelta

        from django.utils import timezone

        today = timezone.localdate()
        months = obj.service_interval_months
        interval_km = obj.service_interval_km

        reasons = []
        date_due = obj.next_maintenance_date is not None and obj.next_maintenance_date <= today
        if date_due:
            reasons.append('date')
        elif obj.next_maintenance_date and obj.next_maintenance_date <= today + timedelta(days=30):
            reasons.append('soon')

        km_due = False
        km_left = None
        if interval_km and obj.last_service_mileage is not None and obj.mileage is not None:
            km_left = (obj.last_service_mileage + interval_km) - obj.mileage
            if km_left <= 0:
                km_due = True
                reasons.append('km')

        return {
            'reasons': reasons,
            'date_due': date_due,
            'km_due': km_due,
            'km_left': km_left,
            'interval_months': months,
            'interval_km': interval_km,
        }

    def get_open_work_order(self, obj):
        """أمر الشغل المفتوح على العربية دي، لو فيه — عشان يبان إنها في الورشة."""
        orders = [
            wo for wo in obj.work_orders.all()
            if wo.status not in (WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED)
        ]
        if not orders:
            return None
        latest = max(orders, key=lambda wo: wo.opened_at)
        return {
            'number': latest.number,
            'status': latest.status,
            'status_label': latest.get_status_display(),
        }


class PartSerializer(serializers.ModelSerializer):
    FIELD_ERRORS = {
        'cost_price': {
            'min_value': ('سعر التكلفة مينفعش يكون بالسالب', 'The cost price cannot be negative'),
            'invalid': ('سعر التكلفة لازم يكون رقم', 'The cost price must be a number'),
        },
        'sale_price': {
            'min_value': ('سعر البيع مينفعش يكون بالسالب', 'The sale price cannot be negative'),
            'invalid': ('سعر البيع لازم يكون رقم', 'The sale price must be a number'),
        },
        'reorder_level': {
            'min_value': ('حد إعادة الطلب مينفعش يكون بالسالب',
                          'The reorder level cannot be negative'),
            'invalid': ('حد إعادة الطلب لازم يكون رقم صحيح',
                        'The reorder level must be a whole number'),
        },
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        apply_field_errors(self, self.FIELD_ERRORS)
    low_stock = serializers.BooleanField(read_only=True)
    stock_value = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Part
        fields = ['id', 'code', 'name_ar', 'name_en', 'unit', 'cost_price', 'sale_price',
                  'stock_qty', 'reorder_level', 'location', 'is_active', 'low_stock',
                  'stock_value', 'warranty_days', 'created_at']
        # الرصيد بيتغير من حركات المخزن بس (إضافة/صرف/جرد)، مش من تعديل القطعة
        read_only_fields = ['id', 'created_at', 'stock_qty']
        extra_kwargs = {
            'cost_price': {'min_value': 0, 'error_messages': {
                'min_value': 'سعر التكلفة مينفعش يكون بالسالب', 'invalid': 'سعر التكلفة لازم يكون رقم'}},
            'sale_price': {'min_value': 0, 'error_messages': {
                'min_value': 'سعر البيع مينفعش يكون بالسالب', 'invalid': 'سعر البيع لازم يكون رقم'}},
            'reorder_level': {'min_value': 0, 'error_messages': {
                'min_value': 'حد إعادة الطلب مينفعش يكون بالسالب', 'invalid': 'حد إعادة الطلب لازم يكون رقم صحيح'}},
        }


class StockMovementSerializer(serializers.ModelSerializer):
    part_name = serializers.CharField(source='part.name_ar', read_only=True)
    work_order_number = serializers.SerializerMethodField()

    class Meta:
        model = StockMovement
        fields = ['id', 'part', 'part_name', 'kind', 'quantity', 'reason', 'work_order',
                  'work_order_number', 'created_at']
        read_only_fields = ['id', 'created_at']

    def get_work_order_number(self, obj):
        return obj.work_order.number if obj.work_order_id else None


class WorkOrderItemSerializer(serializers.ModelSerializer):
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = WorkOrderItem
        fields = ['id', 'work_order', 'service', 'description', 'quantity', 'unit_price', 'total',
                  'quotation_line', 'warranty_days']
        read_only_fields = ['id', 'quotation_line']


class PartUsageSerializer(serializers.ModelSerializer, BilingualMessages):
    part_name = serializers.CharField(source='part.name_ar', read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = PartUsage
        fields = ['id', 'work_order', 'part', 'part_name', 'quantity', 'unit_price', 'total',
                  'returned_at', 'quotation_line', 'customer_supplied', 'warranty_days']
        read_only_fields = ['id', 'returned_at', 'quotation_line']

    def validate(self, attrs):
        work_order = attrs.get('work_order') or getattr(self.instance, 'work_order', None)
        if self.instance is None and work_order is not None \
                and work_order.status == WorkOrder.Status.CANCELLED:
            raise serializers.ValidationError({
                'work_order': self.msg(
                    'أمر الشغل ده ملغي، فمينفعش تصرف عليه قطع غيار.',
                    'This work order is cancelled, so parts cannot be issued against it.')
            })
        part = attrs.get('part') or getattr(self.instance, 'part', None)
        qty = attrs.get('quantity') or getattr(self.instance, 'quantity', 1)
        if self.instance is None and part and not attrs.get('customer_supplied') and part.stock_qty < qty:
            raise serializers.ValidationError(
                {'quantity': self.msg(f'الرصيد المتاح {part.stock_qty} فقط',
                                      f'Only {part.stock_qty} left in stock')}
            )
        return attrs


class WorkOrderSerializer(serializers.ModelSerializer, BilingualMessages):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    items = WorkOrderItemSerializer(many=True, read_only=True)
    part_usages = PartUsageSerializer(many=True, read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    labor_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    parts_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    invoice_count = serializers.IntegerField(source='invoices.count', read_only=True)

    allowed_next = serializers.ListField(child=serializers.CharField(), read_only=True)
    inspections = serializers.SerializerMethodField()
    technician_name = serializers.CharField(source='technician_ref.name', read_only=True, default='')
    tasks = serializers.SerializerMethodField()
    quality = serializers.SerializerMethodField()
    origin_number = serializers.CharField(source='origin_work_order.number', read_only=True, default='')
    warranty_covered = serializers.SerializerMethodField()

    def get_warranty_covered(self, obj):
        return any(c.decision == 'accepted' for c in obj.warranty_claims.all())

    def get_tasks(self, obj):
        rows = list(obj.tasks.all())
        now = timezone.now()
        open_rows = [t for t in rows if t.status in ('pending', 'in_progress')]
        return {'total': len(rows), 'open': len(open_rows), 'done': sum(1 for t in rows if t.status == 'done'),
                'overdue': sum(1 for t in open_rows if t.due_at and t.due_at < now)}

    def get_quality(self, obj):
        reviews = sorted(obj.quality_reviews.all(), key=lambda r: (r.reviewed_at, r.id), reverse=True)
        if not reviews:
            return None
        r = reviews[0]
        return {'result': r.result, 'result_label': r.get_result_display(), 'reviewed_at': r.reviewed_at,
                'notes': r.notes}

    def validate(self, attrs):
        ref = attrs.get('technician_ref')
        if ref is not None:
            attrs['technician'] = ref.name
        elif 'technician_ref' in attrs:
            attrs['technician'] = ''
        return attrs

    def get_inspections(self, obj):
        return [{'id': i.id, 'number': i.number, 'stage': i.stage, 'stage_label': i.get_stage_display(),
                 'status': i.status, 'status_label': i.get_status_display(), 'counts': i.fault_counts()}
                for i in obj.inspections.all()]

    quotation = serializers.SerializerMethodField()

    def get_quotation(self, obj):
        """المقايسة الحالية المربوطة بأمر الشغل (لو فيه)."""
        current = [q for q in obj.quotations.all() if q.status != 'superseded']
        if not current:
            return None
        q = max(current, key=lambda x: (x.version, x.id))
        return {'id': q.id, 'label': f'{q.number} v{q.version}', 'status': q.status,
                'status_label': q.get_status_display(), 'approved_total': str(q.approved_total),
                'pending_count': q.pending_count}

    def validate_status(self, value):
        """مسار الحالات: مفتوح ← جاري ← تم ← تسليم. الملغي والمسلّم نهائيين ومفيش قفز."""
        labels = dict(WorkOrder.Status.choices)
        if self.instance is None:
            if value not in WorkOrder.INITIAL_STATUSES:
                raise serializers.ValidationError(self.msg(
                    'أمر الشغل الجديد لازم يبدأ «مسودة» أو «مفتوح».',
                    'A new work order must start as “draft” or “open”.'))
            return value
        current = self.instance.status
        if value == current:
            return value
        if current == WorkOrder.Status.CANCELLED:
            raise serializers.ValidationError(self.msg(
                'أمر الشغل ده ملغي والقطع رجعت للمخزن، فمينفعش يتفتح تاني. اعمل أمر شغل جديد.',
                'This work order is cancelled and the parts went back to stock, so it cannot be '
                'reopened. Create a new work order.'))
        if current == WorkOrder.Status.DELIVERED:
            raise serializers.ValidationError(self.msg(
                'أمر الشغل ده اتسلّم للعميل، فمينفعش تغيّر حالته. اعمل أمر شغل جديد.',
                'This work order was delivered to the customer, so its status cannot change. '
                'Create a new work order.'))
        if value == WorkOrder.Status.DELIVERED:
            invoices = list(self.instance.invoices.values_list('status', flat=True))
            if invoices and all(s == 'void' for s in invoices):
                raise serializers.ValidationError(self.msg(
                    'فاتورة أمر الشغل ده ملغية. اعمل فاتورة جديدة الأول وبعدين سلّم العربية.',
                    'The invoice for this work order is void. Create a new invoice first, then '
                    'deliver the car.'))
        from .addons import enabled
        if enabled('technicians') and value in (WorkOrder.Status.DONE, WorkOrder.Status.DELIVERED) and current != value:
            n = self.instance.tasks.filter(status__in=('pending', 'in_progress')).count()
            if n:
                raise serializers.ValidationError(self.msg(
                    f'فيه {n} مهمة لسه مخلصتش على أمر الشغل ده. اقفلها أو الغيها الأول.',
                    f'{n} task(s) on this work order are not finished. Close or cancel them first.'))
        if value == WorkOrder.Status.DELIVERED and enabled('technicians'):
            last = self.instance.quality_reviews.order_by('-reviewed_at', '-id').first()
            if last is None or last.result != 'pass':
                raise serializers.ValidationError(self.msg(
                    'لازم مراجعة جودة «مقبول» قبل تسليم العربية. سجّل المراجعة الأول.',
                    'A “pass” quality review is required before delivering the car. Record the '
                    'review first.'))
        allowed = WorkOrder.TRANSITIONS.get(current, ())
        if value not in allowed:
            nxt = '، '.join(labels[s] for s in allowed)
            raise serializers.ValidationError(self.msg(
                f'مينفعش تنقل أمر الشغل من «{labels[current]}» إلى «{labels[value]}». '
                f'الخطوة الجاية المسموحة: {nxt}.',
                f'The work order cannot move from «{labels[current]}» to «{labels[value]}». '
                f'The allowed next step: {nxt}.'))
        return value

    class Meta:
        model = WorkOrder
        fields = ['id', 'number', 'customer', 'customer_name', 'customer_phone', 'vehicle',
                  'vehicle_label', 'booking', 'status', 'status_label', 'technician', 'mileage_in',
                  'complaint', 'diagnosis', 'notes', 'discount', 'tax_rate', 'opened_at',
                  'closed_at', 'items', 'part_usages', 'labor_total', 'parts_total', 'subtotal',
                  'tax_amount', 'total', 'invoice_count', 'allowed_next', 'quotation', 'inspections', 'technician_ref',
                  'technician_name', 'tasks', 'quality', 'origin_work_order', 'origin_number', 'warranty_covered',
                  'source', 'utm_campaign']
        read_only_fields = ['id', 'number', 'opened_at', 'closed_at', 'origin_work_order', 'source', 'utm_campaign']


class InvoiceLineSerializer(serializers.ModelSerializer):
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = InvoiceLine
        fields = ['id', 'invoice', 'description', 'quantity', 'unit_price', 'total']
        read_only_fields = ['id']


class InvoicePaymentSerializer(serializers.ModelSerializer):
    reversed = serializers.SerializerMethodField()

    def get_reversed(self, obj):
        return hasattr(obj, 'reversed_by')

    class Meta:
        model = InvoicePayment
        fields = ['id', 'amount', 'method', 'paid_at', 'note', 'reversal_of', 'reversed', 'created_at']
        read_only_fields = ['id', 'created_at', 'reversal_of']


class InvoiceSerializer(serializers.ModelSerializer, BilingualMessages):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default='')
    quotation_label = serializers.SerializerMethodField()
    lines = InvoiceLineSerializer(many=True, read_only=True)
    payments = InvoicePaymentSerializer(many=True, read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Invoice
        fields = ['id', 'number', 'public_token', 'work_order', 'work_order_number', 'customer', 'customer_name',
                  'customer_phone', 'vehicle', 'vehicle_label', 'issued_at', 'due_at', 'status',
                  'status_label', 'tax_rate', 'discount', 'amount_paid', 'notes', 'quotation',
                  'quotation_label', 'lines',
                  'payments', 'subtotal', 'tax_amount', 'total', 'balance', 'created_at', 'source', 'utm_campaign']
        # المدفوع بيتحسب من الدفعات، فمش بيتكتب من الـ API
        read_only_fields = ['id', 'number', 'created_at', 'amount_paid', 'quotation', 'source', 'utm_campaign']

    def get_quotation_label(self, obj):
        q = obj.quotation
        return f'{q.number} v{q.version}' if q else ''

    def validate(self, attrs):
        """الفاتورة مابتبقاش مدفوعة غير لما الدفعات المسجلة تغطي الإجمالي."""
        new_status = attrs.get('status')
        if new_status != Invoice.Status.PAID:
            return attrs
        invoice = self.instance
        total = invoice.total if invoice is not None else Decimal('0')
        recorded = invoice.recorded_payments() if invoice is not None else Decimal('0')
        if recorded < total:
            raise serializers.ValidationError({
                'status': self.msg(
                    'الفاتورة مابقتش مدفوعة من غير دفعات مسجلة. سجّل الدفعة الأول '
                    f'(المسجل {recorded} من {total}).',
                    'The invoice cannot be paid without recorded payments. Record the payment '
                    f'first ({recorded} of {total} recorded).')
            })
        return attrs
