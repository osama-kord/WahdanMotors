import calendar
from datetime import timedelta
from decimal import Decimal

from django.conf import settings
from django.db import models
from django.utils import timezone

from customers.models import Customer


def add_months(day, months):
    """نفس اليوم بعد عدد شهور، مع تثبيت اليوم على آخر يوم في الشهر لو مش موجود."""
    month_index = day.month - 1 + months
    year = day.year + month_index // 12
    month = month_index % 12 + 1
    last_day = calendar.monthrange(year, month)[1]
    return day.replace(year=year, month=month, day=min(day.day, last_day))


def next_number(model, prefix):
    """Sequential document number like WO-0007 / INV-0003 (demo-grade, single writer)."""
    last = model.objects.order_by('-id').first()
    return f'{prefix}-{(last.id if last else 0) + 1:04d}'


class VehicleType(models.TextChoices):
    PASSENGER = 'passenger', 'ملاكي'
    SUV = 'suv', 'دفع رباعي / SUV'
    PICKUP = 'pickup', 'نقل / ربع نقل'
    VAN = 'van', 'ميكروباص / فان'
    MOTORCYCLE = 'motorcycle', 'موتوسيكل'


class Vehicle(models.Model):
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='vehicles')
    make = models.CharField('الماركة', max_length=60)
    model = models.CharField('الموديل', max_length=60)
    year = models.PositiveIntegerField('سنة الصنع', null=True, blank=True)
    plate_number = models.CharField('رقم اللوحة', max_length=20, blank=True)
    vin = models.CharField('رقم الشاسيه', max_length=40, blank=True)
    color = models.CharField('اللون', max_length=30, blank=True)
    mileage = models.PositiveIntegerField('العداد (كم)', null=True, blank=True)
    last_service_mileage = models.PositiveIntegerField('عداد آخر صيانة (كم)', null=True, blank=True)
    next_maintenance_date = models.DateField('موعد الصيانة القادمة', null=True, blank=True)
    # فاصل الصيانة لكل عربية لوحدها (مفيش فاصل عام للورشة)
    service_interval_months = models.PositiveIntegerField('فاصل صيانة العربية (شهور)', default=6)
    service_interval_km = models.PositiveIntegerField('فاصل صيانة العربية (كم)', default=10000)
    vehicle_type = models.CharField('نوع العربية', max_length=20, choices=VehicleType.choices, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['customer__name', 'make', 'model']
        verbose_name = 'سيارة'
        verbose_name_plural = 'سيارات العملاء'

    @property
    def label(self):
        """وصف العربية للعرض: الماركة والموديل واللوحة، ومن غير شرطات فاضية.

        الماركة والموديل ممكن يكونوا فاضيين (أو '—' من ترحيل البيانات القديمة)،
        فبنعرض اللي موجود بس. بيرجع نص فاضي لو مفيش أي بيانات عن العربية.
        """
        name = ' '.join(
            p.strip() for p in (self.make, self.model)
            if p and p.strip() and p.strip() not in ('—', '-', '–')
        )
        if self.plate_number:
            return f'{name} - {self.plate_number}' if name else self.plate_number
        return name

    def __str__(self):
        return self.label or 'عربية من غير بيانات'


class Part(models.Model):
    code = models.CharField('الكود', max_length=40, unique=True)
    name_ar = models.CharField('الاسم', max_length=120)
    name_en = models.CharField('الاسم بالإنجليزي', max_length=120, blank=True)
    unit = models.CharField('الوحدة', max_length=20, default='قطعة')
    cost_price = models.DecimalField('سعر التكلفة', max_digits=10, decimal_places=2, default=0)
    sale_price = models.DecimalField('سعر البيع', max_digits=10, decimal_places=2, default=0)
    stock_qty = models.IntegerField('الرصيد', default=0)
    reorder_level = models.PositiveIntegerField('حد إعادة الطلب', default=3)
    warranty_days = models.PositiveIntegerField('مدة الضمان الافتراضية (يوم)', default=0)
    location = models.CharField('مكان التخزين', max_length=60, blank=True)
    is_active = models.BooleanField('متاح', default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name_ar']
        verbose_name = 'قطعة غيار'
        verbose_name_plural = 'مخزن قطع الغيار'

    def __str__(self):
        return f'{self.name_ar} ({self.code})'

    @property
    def low_stock(self):
        return self.stock_qty <= self.reorder_level

    @property
    def stock_value(self):
        return Decimal(self.stock_qty) * (self.cost_price or Decimal('0'))


class WorkOrder(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'مسودة'
        OPEN = 'open', 'مفتوح'
        IN_PROGRESS = 'in_progress', 'جاري العمل'
        WAITING_PARTS = 'waiting_parts', 'بانتظار قطع غيار'
        DONE = 'done', 'تم العمل'
        DELIVERED = 'delivered', 'تم التسليم'
        CANCELLED = 'cancelled', 'ملغي'

    number = models.CharField('رقم أمر الشغل', max_length=20, unique=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='work_orders')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='work_orders')
    booking = models.OneToOneField('bookings.Booking', on_delete=models.SET_NULL, null=True, blank=True, related_name='work_order')
    status = models.CharField('الحالة', max_length=20, choices=Status.choices, default=Status.OPEN)
    technician = models.CharField('الفني المسؤول', max_length=80, blank=True)
    technician_ref = models.ForeignKey('Technician', on_delete=models.SET_NULL, null=True, blank=True,
                                       related_name='work_orders', verbose_name='الفني (سجل)')
    origin_work_order = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True,
                                          related_name='followups', verbose_name='أمر الشغل الأصلي (شكوى متكررة)')
    mileage_in = models.PositiveIntegerField('العداد عند الدخول (كم)', null=True, blank=True)
    complaint = models.TextField('شكوى العميل', blank=True)
    diagnosis = models.TextField('التشخيص', blank=True)
    notes = models.TextField('ملاحظات داخلية', blank=True)
    discount = models.DecimalField('خصم', max_digits=10, decimal_places=2, default=0)
    tax_rate = models.DecimalField('نسبة الضريبة %', max_digits=5, decimal_places=2, default=0)
    opened_at = models.DateTimeField('تاريخ الفتح', auto_now_add=True)
    closed_at = models.DateTimeField('تاريخ الإغلاق', null=True, blank=True)
    # مصدر الحملة: بيتنسخ من الحجز وقت ما أمر الشغل يتربط بيه، فيفضل موجود حتى لو الحجز اتمسح
    source = models.CharField('مصدر الحملة', max_length=60, blank=True, default='')
    utm_medium = models.CharField(max_length=60, blank=True, default='')
    utm_campaign = models.CharField('اسم الحملة', max_length=80, blank=True, default='')

    class Meta:
        ordering = ['-opened_at']
        verbose_name = 'أمر شغل'
        verbose_name_plural = 'أوامر الشغل'

    def __str__(self):
        return f'{self.number} - {self.customer.name}'

    CLOSED_STATUSES = ('done', 'delivered')

    # مسار الحالات المسموح. مفيش قفز: مفتوح ← جاري ← تم ← تسليم. الملغي والمسلّم نهائيين.
    TRANSITIONS = {
        'draft': ('open', 'cancelled'),
        'open': ('in_progress', 'cancelled'),
        'in_progress': ('waiting_parts', 'done', 'cancelled'),
        'waiting_parts': ('in_progress', 'cancelled'),
        'done': ('delivered', 'in_progress'),
        'delivered': (),
        'cancelled': (),
    }
    INITIAL_STATUSES = ('draft', 'open')

    @property
    def allowed_next(self):
        return list(self.TRANSITIONS.get(self.status, ()))

    def save(self, *args, **kwargs):
        previous_status = None
        if self.pk:
            previous_status = (WorkOrder.objects.filter(pk=self.pk)
                               .values_list('status', flat=True).first())
        if not self.number:
            self.number = next_number(WorkOrder, 'WO')
        if self.status in (self.Status.DONE, self.Status.DELIVERED) and not self.closed_at:
            self.closed_at = timezone.now()
        self.copy_attribution_from_booking()
        super().save(*args, **kwargs)
        closing_now = (self.status in self.CLOSED_STATUSES
                       and previous_status not in self.CLOSED_STATUSES)
        if closing_now:
            self.apply_service_close()
        if self.status == self.Status.DELIVERED and previous_status != self.Status.DELIVERED:
            self.create_warranties()
        if self.status == self.Status.CANCELLED and previous_status != self.Status.CANCELLED:
            self.return_parts()

    def copy_attribution_from_booking(self):
        """نسخ مصدر الحملة من الحجز مرة واحدة، من غير ما نكتب فوق مصدر اتسجّل قبل كده."""
        if self.source or self.utm_campaign or not self.booking_id:
            return
        booking = self.booking
        self.source = booking.source or ''
        self.utm_medium = booking.utm_medium or ''
        self.utm_campaign = booking.utm_campaign or ''

    def create_warranties(self):
        """التسليم = بداية الضمان. بيتعمل سجل ضمان لكل بند أجرة أو قطعة ليها مدة ضمان (القطع اللي من العميل مالهاش ضمان)."""
        from .addons import enabled
        if not enabled('warranty'):
            return
        start = timezone.localdate()
        for it in self.items.filter(warranty_days__gt=0):
            Warranty.objects.get_or_create(
                work_order=self, item=it,
                defaults={'description': it.description, 'days': it.warranty_days, 'start_date': start,
                          'end_date': start + timedelta(days=it.warranty_days)})
        for u in self.part_usages.filter(warranty_days__gt=0, customer_supplied=False,
                                         returned_at__isnull=True).select_related('part'):
            Warranty.objects.get_or_create(
                work_order=self, part_usage=u,
                defaults={'description': u.part.name_ar, 'days': u.warranty_days, 'start_date': start,
                          'end_date': start + timedelta(days=u.warranty_days)})

    def apply_service_close(self):
        """أمر الشغل اتقفل: نظبط موعد الصيانة القادم وعداد آخر صيانة على العربية."""
        vehicle = self.vehicle
        if vehicle is None:
            return
        months = vehicle.service_interval_months
        closed_on = timezone.localdate(self.closed_at or timezone.now())
        vehicle.next_maintenance_date = add_months(closed_on, months)
        if self.mileage_in:
            vehicle.last_service_mileage = self.mileage_in
            if not vehicle.mileage or self.mileage_in > vehicle.mileage:
                vehicle.mileage = self.mileage_in
        vehicle.save()

    @property
    def labor_total(self):
        return sum((i.total for i in self.items.all()), Decimal('0'))

    @property
    def parts_total(self):
        return sum((p.total for p in self.part_usages.all() if p.returned_at is None), Decimal('0'))

    def return_parts(self):
        """إلغاء أمر شغل: القطع المصروفة بترجع للمخزن بحركة إضافة واضحة."""
        for usage in self.part_usages.filter(returned_at__isnull=True, customer_supplied=False).select_related('part'):
            part = usage.part
            part.stock_qty = part.stock_qty + usage.quantity
            part.save(update_fields=['stock_qty'])
            StockMovement.objects.create(
                part=part, kind=StockMovement.Kind.IN, quantity=usage.quantity,
                reason=f'إرجاع قطع غيار — إلغاء أمر شغل {self.number}', work_order=self,
            )
            usage.returned_at = timezone.now()
            usage.save(update_fields=['returned_at'])

    @property
    def subtotal(self):
        return self.labor_total + self.parts_total - (self.discount or Decimal('0'))

    @property
    def tax_amount(self):
        return (self.subtotal * (self.tax_rate or Decimal('0')) / Decimal('100')).quantize(Decimal('0.01'))

    @property
    def total(self):
        return (self.subtotal + self.tax_amount).quantize(Decimal('0.01'))


class WorkOrderItem(models.Model):
    """سطر عمل / أجرة داخل أمر الشغل."""
    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name='items')
    service = models.ForeignKey('services.Service', on_delete=models.SET_NULL, null=True, blank=True)
    description = models.CharField('الوصف', max_length=200)
    quantity = models.DecimalField('الكمية / الساعات', max_digits=8, decimal_places=2, default=1)
    unit_price = models.DecimalField('سعر الوحدة', max_digits=10, decimal_places=2, default=0)
    # لو البند ده اتنفّذ من بند معتمد في مقايسة (مرة واحدة بس)
    quotation_line = models.OneToOneField('workshop.QuotationLine', null=True, blank=True,
                                          on_delete=models.SET_NULL, related_name='work_order_item')
    warranty_days = models.PositiveIntegerField('مدة الضمان (يوم)', default=0)

    class Meta:
        ordering = ['id']
        verbose_name = 'بند أجرة'
        verbose_name_plural = 'بنود الأجرة'

    def __str__(self):
        return self.description

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_price)).quantize(Decimal('0.01'))


class StockMovement(models.Model):
    class Kind(models.TextChoices):
        IN = 'in', 'إضافة للمخزن'
        OUT = 'out', 'صرف من المخزن'
        ADJUST = 'adjust', 'تسوية جرد'

    part = models.ForeignKey(Part, on_delete=models.CASCADE, related_name='movements')
    kind = models.CharField('النوع', max_length=10, choices=Kind.choices)
    quantity = models.IntegerField('الكمية')
    reason = models.CharField('السبب', max_length=200, blank=True)
    work_order = models.ForeignKey(WorkOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='stock_movements')
    purchase = models.ForeignKey('workshop.PurchaseInvoice', on_delete=models.SET_NULL, null=True, blank=True,
                                 related_name='stock_movements')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'حركة مخزن'
        verbose_name_plural = 'حركات المخزن'


class PartUsage(models.Model):
    """قطعة غيار مصروفة على أمر شغل."""
    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name='part_usages')
    part = models.ForeignKey(Part, on_delete=models.PROTECT, related_name='usages')
    quantity = models.PositiveIntegerField('الكمية', default=1)
    unit_price = models.DecimalField('سعر البيع', max_digits=10, decimal_places=2, default=0)
    returned_at = models.DateTimeField('تاريخ الإرجاع', null=True, blank=True)
    warranty_days = models.PositiveIntegerField('مدة الضمان (يوم)', default=0)
    customer_supplied = models.BooleanField('قطعة من العميل (مش من مخزن الورشة)', default=False)
    unit_cost = models.DecimalField('التكلفة وقت الصرف', max_digits=10, decimal_places=2, null=True, blank=True)
    quotation_line = models.OneToOneField('workshop.QuotationLine', null=True, blank=True,
                                          on_delete=models.SET_NULL, related_name='part_usage')

    class Meta:
        ordering = ['id']
        verbose_name = 'قطعة مصروفة'
        verbose_name_plural = 'قطع الغيار المصروفة'

    def __str__(self):
        return f'{self.part.name_ar} x{self.quantity}'

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_price)).quantize(Decimal('0.01'))

    @property
    def cost_total(self):
        if self.customer_supplied:
            return Decimal('0.00')
        cost = self.unit_cost if self.unit_cost is not None else (self.part.cost_price or Decimal('0'))
        return (Decimal(self.quantity) * Decimal(cost)).quantize(Decimal('0.01'))

    def save(self, *args, **kwargs):
        creating = self.pk is None
        if creating and not self.unit_price and not self.customer_supplied:
            self.unit_price = self.part.sale_price
        if creating and not self.warranty_days and not self.customer_supplied:
            self.warranty_days = self.part.warranty_days
        if creating and self.unit_cost is None:
            self.unit_cost = Decimal('0') if self.customer_supplied else self.part.cost_price
        super().save(*args, **kwargs)
        if creating and not self.customer_supplied:
            self.part.stock_qty = self.part.stock_qty - self.quantity
            self.part.save(update_fields=['stock_qty'])
            StockMovement.objects.create(
                part=self.part, kind=StockMovement.Kind.OUT, quantity=self.quantity,
                reason=f'صرف على أمر شغل {self.work_order.number}', work_order=self.work_order,
            )


class Invoice(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'مسودة'
        SENT = 'sent', 'مرسلة'
        PAID = 'paid', 'مدفوعة'
        VOID = 'void', 'ملغية'

    number = models.CharField('رقم الفاتورة', max_length=20, unique=True, blank=True)
    public_token = models.CharField('لينك عام للعميل', max_length=32, unique=True, blank=True)
    work_order = models.ForeignKey(WorkOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    quotation = models.ForeignKey('workshop.Quotation', on_delete=models.SET_NULL, null=True, blank=True,
                                  related_name='invoices')
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='invoices')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    issued_at = models.DateField('تاريخ الإصدار', default=timezone.localdate)
    due_at = models.DateField('تاريخ الاستحقاق', null=True, blank=True)
    status = models.CharField('الحالة', max_length=10, choices=Status.choices, default=Status.DRAFT)
    tax_rate = models.DecimalField('نسبة الضريبة %', max_digits=5, decimal_places=2, default=0)
    discount = models.DecimalField('خصم', max_digits=10, decimal_places=2, default=0)
    amount_paid = models.DecimalField('المدفوع', max_digits=10, decimal_places=2, default=0)
    notes = models.TextField('ملاحظات', blank=True)
    # مصدر الحملة: بيتنسخ من أمر الشغل وقت إنشاء الفاتورة، فيفضل موجود حتى لو الحجز اتمسح
    source = models.CharField('مصدر الحملة', max_length=60, blank=True, default='')
    utm_medium = models.CharField(max_length=60, blank=True, default='')
    utm_campaign = models.CharField('اسم الحملة', max_length=80, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'فاتورة'
        verbose_name_plural = 'الفواتير'

    def __str__(self):
        return f'{self.number} - {self.customer.name}'

    def save(self, *args, **kwargs):
        if not self.number:
            self.number = next_number(Invoice, 'INV')
        if not self.public_token:
            import uuid
            self.public_token = uuid.uuid4().hex
        if self.work_order_id and not (self.source or self.utm_campaign):
            wo = self.work_order
            self.source, self.utm_medium, self.utm_campaign = wo.source, wo.utm_medium, wo.utm_campaign
        super().save(*args, **kwargs)

    @property
    def subtotal(self):
        return sum((l.total for l in self.lines.all()), Decimal('0'))

    @property
    def tax_amount(self):
        return (self.subtotal * (self.tax_rate or Decimal('0')) / Decimal('100')).quantize(Decimal('0.01'))

    @property
    def total(self):
        return (self.subtotal + self.tax_amount - (self.discount or Decimal('0'))).quantize(Decimal('0.01'))

    @property
    def balance(self):
        return (self.total - (self.amount_paid or Decimal('0'))).quantize(Decimal('0.01'))

    def recorded_payments(self):
        """إجمالي الدفعات المسجلة فعليًا على الفاتورة."""
        from django.db.models import Sum
        return (self.payments.aggregate(total=Sum('amount'))['total'] or Decimal('0')).quantize(Decimal('0.01'))

    def recalc_amount_paid(self):
        """المدفوع بيتحسب من الدفعات بس — مفيش رقم بيتكتب بالإيد."""
        paid = self.recorded_payments()
        self.amount_paid = paid
        if self.status != self.Status.VOID:
            if self.total > 0 and paid >= self.total:
                self.status = self.Status.PAID
            elif self.status == self.Status.PAID and paid < self.total:
                self.status = self.Status.SENT
        self.save(update_fields=['amount_paid', 'status'])
        return paid


class PayMethod(models.TextChoices):
    CASH = 'cash', 'كاش'
    CARD = 'card', 'كارت / فيزا'
    TRANSFER = 'transfer', 'تحويل بنكي'
    WALLET = 'wallet', 'محفظة إلكترونية'
    OTHER = 'other', 'أخرى'


class InvoicePayment(models.Model):
    """دفعة على فاتورة. المدفوع على الفاتورة بيتحسب من الدفعات دي."""
    method = models.CharField('طريقة الدفع', max_length=10, choices=PayMethod.choices, default=PayMethod.CASH)
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='payments')
    amount = models.DecimalField('المبلغ', max_digits=10, decimal_places=2)
    paid_at = models.DateTimeField('تاريخ الدفع', default=timezone.now)
    note = models.CharField('ملاحظة', max_length=200, blank=True)
    reversal_of = models.OneToOneField('self', null=True, blank=True, on_delete=models.PROTECT,
                                       related_name='reversed_by', verbose_name='بتعكس دفعة')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-paid_at', '-id']
        verbose_name = 'دفعة'
        verbose_name_plural = 'الدفعات'

    def __str__(self):
        return f'{self.invoice.number} - {self.amount}'


class InvoiceLine(models.Model):
    invoice = models.ForeignKey(Invoice, on_delete=models.CASCADE, related_name='lines')
    description = models.CharField('الوصف', max_length=200)
    quantity = models.DecimalField('الكمية', max_digits=8, decimal_places=2, default=1)
    unit_price = models.DecimalField('سعر الوحدة', max_digits=10, decimal_places=2, default=0)

    class Meta:
        ordering = ['id']
        verbose_name = 'بند فاتورة'
        verbose_name_plural = 'بنود الفاتورة'

    def __str__(self):
        return self.description

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_price)).quantize(Decimal('0.01'))


class Quotation(models.Model):
    """مقايسة (عرض سعر) للعميل قبل بدء الشغل. كل تعديل بعد الإرسال بيطلع نسخة جديدة."""

    class Status(models.TextChoices):
        DRAFT = 'draft', 'مسودة'
        SENT = 'sent', 'مرسلة للعميل'
        APPROVED = 'approved', 'معتمدة'
        PARTIAL = 'partial', 'معتمدة جزئيًا'
        REJECTED = 'rejected', 'مرفوضة'
        SUPERSEDED = 'superseded', 'نسخة قديمة'

    number = models.CharField('رقم المقايسة', max_length=20, blank=True)
    version = models.PositiveIntegerField('النسخة', default=1)
    public_token = models.CharField('لينك العميل', max_length=32, unique=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='quotations')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.SET_NULL, null=True, blank=True, related_name='quotations')
    work_order = models.ForeignKey(WorkOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='quotations')
    status = models.CharField('الحالة', max_length=12, choices=Status.choices, default=Status.DRAFT)
    notes = models.TextField('ملاحظات للعميل', blank=True)
    sent_at = models.DateTimeField('تاريخ الإرسال', null=True, blank=True)
    decided_at = models.DateTimeField('تاريخ آخر قرار', null=True, blank=True)
    created_by = models.CharField('أنشأها', max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        unique_together = [('number', 'version')]
        verbose_name = 'مقايسة'
        verbose_name_plural = 'المقايسات'

    def __str__(self):
        return f'{self.number} v{self.version}'

    def save(self, *args, **kwargs):
        if not self.number:
            self.number = next_number(Quotation, 'QT')
        if not self.public_token:
            import uuid
            self.public_token = uuid.uuid4().hex
        super().save(*args, **kwargs)

    EDITABLE = ('draft',)
    DECIDABLE = ('sent', 'approved', 'partial', 'rejected')

    @property
    def labor_total(self):
        return sum((l.total for l in self.lines.all() if l.kind == 'labor'), Decimal('0'))

    @property
    def parts_total(self):
        return sum((l.total for l in self.lines.all() if l.kind == 'part'), Decimal('0'))

    @property
    def total(self):
        return self.labor_total + self.parts_total

    @property
    def approved_total(self):
        return sum((l.total for l in self.lines.all() if l.decision == 'approved'), Decimal('0'))

    @property
    def pending_count(self):
        return sum(1 for l in self.lines.all() if l.decision == 'pending')

    def refresh_status(self):
        """بعد كل قرار: لو مفيش بند معلّق الحالة بتتحدد من القرارات."""
        if self.status in (self.Status.DRAFT, self.Status.SUPERSEDED):
            return
        lines = list(self.lines.all())
        if not lines or any(l.decision == 'pending' for l in lines):
            self.status = self.Status.SENT
        else:
            approved = sum(1 for l in lines if l.decision == 'approved')
            self.status = (self.Status.APPROVED if approved == len(lines)
                           else self.Status.REJECTED if approved == 0 else self.Status.PARTIAL)
        self.save(update_fields=['status'])


class QuotationLine(models.Model):
    """بند في مقايسة: أجرة أو قطعة غيار. العميل بيوافق أو يرفض كل بند لوحده."""

    class Kind(models.TextChoices):
        LABOR = 'labor', 'أجرة'
        PART = 'part', 'قطعة غيار'

    class Decision(models.TextChoices):
        PENDING = 'pending', 'في الانتظار'
        APPROVED = 'approved', 'موافق'
        REJECTED = 'rejected', 'مرفوض'

    class Channel(models.TextChoices):
        LINK = 'link', 'من لينك المقايسة'
        IN_PERSON = 'in_person', 'شخصيًا في الورشة'
        PHONE = 'phone', 'تليفون'
        WHATSAPP = 'whatsapp', 'واتساب'

    quotation = models.ForeignKey(Quotation, on_delete=models.CASCADE, related_name='lines')
    kind = models.CharField('النوع', max_length=10, choices=Kind.choices, default=Kind.LABOR)
    part = models.ForeignKey(Part, on_delete=models.PROTECT, null=True, blank=True, related_name='quotation_lines')
    description = models.CharField('الوصف', max_length=200)
    details = models.CharField('تفاصيل', max_length=300, blank=True)
    quantity = models.DecimalField('الكمية', max_digits=8, decimal_places=2, default=1)
    unit_price = models.DecimalField('سعر الوحدة', max_digits=10, decimal_places=2, default=0)
    decision = models.CharField('قرار العميل', max_length=10, choices=Decision.choices, default=Decision.PENDING)
    decided_at = models.DateTimeField('تاريخ القرار', null=True, blank=True)
    decided_via = models.CharField('طريقة الموافقة', max_length=12, choices=Channel.choices, blank=True)
    decided_by = models.CharField('سجّلها', max_length=150, blank=True)
    decision_note = models.CharField('ملاحظة القرار', max_length=300, blank=True)

    class Meta:
        ordering = ['id']
        verbose_name = 'بند مقايسة'
        verbose_name_plural = 'بنود المقايسة'

    def __str__(self):
        return self.description

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_price)).quantize(Decimal('0.01'))

    @property
    def consumed(self):
        return (hasattr(self, 'work_order_item') and self.work_order_item is not None) or \
               (hasattr(self, 'part_usage') and self.part_usage is not None)


class WorkshopSettings(models.Model):
    """إعدادات سعة الورشة — صف واحد فقط."""
    daily_capacity = models.PositiveIntegerField('عدد السيارات في اليوم', default=8)
    max_per_slot = models.PositiveIntegerField('أقصى عدد في نفس الميعاد', default=2)
    slot_minutes = models.PositiveIntegerField('مدة الميعاد (دقائق)', default=60)
    open_time = models.TimeField('بداية العمل', default='09:00')
    close_time = models.TimeField('نهاية العمل', default='18:00')
    working_days = models.CharField('أيام العمل (0=الاثنين ... 6=الأحد)', max_length=20, default='0,1,2,3,4,6')
    # مصدر الحقيقة الوحيد لمواعيد العمل: كل يوم (0=الاثنين ... 6=الأحد) إجازة أو من/إلى.
    # الأعمدة القديمة (working_days / open_time / close_time) بتتحدّث تلقائيًا منه وماحدش بيقرا منها.
    hours = models.JSONField('مواعيد العمل لكل يوم', default=list, blank=True)
    # الوضع البسيط: الإضافات كلها مقفولة افتراضيًا، والمدير بيفتح كل واحدة من الإعدادات.
    addon_quotations = models.BooleanField('المقايسات', default=False)
    addon_inspections = models.BooleanField('الفحص والتشخيص', default=False)
    addon_technicians = models.BooleanField('الفنيين والمهام ومراجعة الجودة', default=False)
    addon_accounting = models.BooleanField('الحسابات والمشتريات والأرباح', default=False)
    addon_warranty = models.BooleanField('الضمان وما بعد البيع', default=False)
    addon_stats = models.BooleanField('الإحصائيات', default=False)
    addon_audit = models.BooleanField('سجل المراجعة', default=False)
    addon_campaigns = models.BooleanField('الحملات الإعلانية', default=False)

    class Meta:
        verbose_name = 'إعدادات الورشة'
        verbose_name_plural = 'إعدادات الورشة'

    def __str__(self):
        return 'إعدادات الورشة'

    def save(self, *args, **kwargs):
        self.pk = 1
        rows = self.get_hours()
        self.hours = rows
        open_rows = [r for r in rows if not r['closed']]
        if open_rows:
            self.working_days = ','.join(str(r['day']) for r in open_rows)
            self.open_time = min(r['open'] for r in open_rows)
            self.close_time = max(r['close'] for r in open_rows)
        super().save(*args, **kwargs)

    @classmethod
    def get_solo(cls):
        obj, _ = cls.objects.get_or_create(pk=1)
        return obj

    def get_hours(self):
        """سبعة صفوف {day, closed, open, close} (الأوقات HH:MM). لو hours لسه فاضية بتتبني من الأعمدة القديمة."""
        stored = self.hours if isinstance(self.hours, list) else []
        by_day = {}
        for r in stored:
            if isinstance(r, dict) and isinstance(r.get('day'), int) and 0 <= r['day'] <= 6:
                by_day[r['day']] = r
        if len(by_day) == 7:
            return [{'day': d, 'closed': bool(by_day[d].get('closed')),
                     'open': str(by_day[d].get('open') or '09:00')[:5],
                     'close': str(by_day[d].get('close') or '18:00')[:5]} for d in range(7)]
        legacy_days = {int(d) for d in (self.working_days or '').split(',') if d.strip().isdigit()}
        open_, close = str(self.open_time)[:5], str(self.close_time)[:5]
        return [{'day': d, 'closed': d not in legacy_days, 'open': open_, 'close': close} for d in range(7)]

    def hours_for(self, weekday):
        """(open_time, close_time) كـ time، أو None لو اليوم إجازة."""
        from datetime import time as clock
        row = self.get_hours()[weekday]
        if row['closed']:
            return None
        h1, m1 = row['open'].split(':')
        h2, m2 = row['close'].split(':')
        return clock(int(h1), int(m1)), clock(int(h2), int(m2))

    @property
    def day_list(self):
        return [str(r['day']) for r in self.get_hours() if not r['closed']]



SYSTEMS = [
    ('engine', 'المحرك'), ('gearbox', 'الفتيس'), ('suspension', 'العفشة'), ('brakes', 'الفرامل'),
    ('electrical', 'الكهرباء'), ('ac', 'التكييف'), ('tyres', 'الكاوتش'), ('body', 'الهيكل والزجاج'),
    ('other', 'أخرى'),
]


class InspectionTemplate(models.Model):
    """قائمة فحص قابلة للتعديل لكل نوع عربية. vehicle_type فاضي = تنفع لأي نوع."""
    name = models.CharField('اسم القائمة', max_length=80)
    vehicle_type = models.CharField('نوع العربية', max_length=20, choices=VehicleType.choices, blank=True)
    is_active = models.BooleanField('شغالة', default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['vehicle_type', 'name']
        verbose_name = 'قائمة فحص'
        verbose_name_plural = 'قوائم الفحص'

    def __str__(self):
        return self.name


class InspectionTemplateItem(models.Model):
    template = models.ForeignKey(InspectionTemplate, on_delete=models.CASCADE, related_name='items')
    system = models.CharField('المنظومة', max_length=20, choices=SYSTEMS)
    name = models.CharField('البند', max_length=120)
    position = models.PositiveIntegerField('الترتيب', default=0)
    is_active = models.BooleanField('شغال', default=True)

    class Meta:
        ordering = ['position', 'id']
        verbose_name = 'بند قائمة فحص'
        verbose_name_plural = 'بنود قوائم الفحص'

    def __str__(self):
        return f'{self.get_system_display()}: {self.name}'


class Inspection(models.Model):
    class Stage(models.TextChoices):
        INTAKE = 'intake', 'استلام العربية'
        DIAGNOSIS = 'diagnosis', 'فحص وتشخيص'
        HANDOVER = 'handover', 'تسليم العربية'

    class Status(models.TextChoices):
        DRAFT = 'draft', 'جاري الفحص'
        COMPLETED = 'completed', 'مكتمل'

    class Fuel(models.TextChoices):
        EMPTY = 'empty', 'فاضي'
        QUARTER = 'quarter', 'ربع'
        HALF = 'half', 'نص'
        THREE_QUARTERS = 'three_quarters', 'ثلاث أرباع'
        FULL = 'full', 'فل'

    number = models.CharField(max_length=20, unique=True, blank=True)
    public_token = models.CharField(max_length=40, unique=True, blank=True)
    work_order = models.ForeignKey(WorkOrder, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='inspections')
    vehicle = models.ForeignKey(Vehicle, on_delete=models.PROTECT, related_name='inspections')
    customer = models.ForeignKey(Customer, on_delete=models.PROTECT, related_name='inspections')
    template = models.ForeignKey(InspectionTemplate, on_delete=models.SET_NULL, null=True, blank=True,
                                 related_name='inspections')
    stage = models.CharField(max_length=12, choices=Stage.choices, default=Stage.DIAGNOSIS)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.DRAFT)
    mileage = models.PositiveIntegerField('العداد (كم)', null=True, blank=True)
    fuel_level = models.CharField('البنزين', max_length=16, choices=Fuel.choices, blank=True)
    warning_lights = models.CharField('لمبات التحذير', max_length=200, blank=True)
    exterior_notes = models.TextField('حالة الهيكل الخارجي', blank=True)
    belongings = models.CharField('متعلقات في العربية', max_length=200, blank=True)
    summary = models.TextField('ملخص للعميل', blank=True)
    inspector = models.CharField('الفاحص', max_length=80, blank=True)
    shared_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    created_by = models.CharField(max_length=150, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'فحص'
        verbose_name_plural = 'الفحوصات'

    def __str__(self):
        return self.number

    def save(self, *args, **kwargs):
        import secrets
        if not self.public_token:
            self.public_token = secrets.token_hex(16)
        if not self.number:
            self.number = next_number(Inspection, 'INS')
        super().save(*args, **kwargs)

    def fault_counts(self):
        items = list(self.items.all())
        return {
            'ok': sum(1 for i in items if i.condition == 'ok'),
            'follow_up': sum(1 for i in items if i.condition == 'follow_up'),
            'repair': sum(1 for i in items if i.condition == 'repair'),
            'unchecked': sum(1 for i in items if i.condition == 'unchecked'),
        }


class InspectionItem(models.Model):
    class Condition(models.TextChoices):
        UNCHECKED = 'unchecked', 'لسه ما اتفحصش'
        OK = 'ok', 'سليم'
        FOLLOW_UP = 'follow_up', 'يحتاج متابعة'
        REPAIR = 'repair', 'يحتاج إصلاح'

    class Severity(models.TextChoices):
        NONE = '', ''
        LOW = 'low', 'بسيطة'
        MEDIUM = 'medium', 'متوسطة'
        HIGH = 'high', 'عالية'
        CRITICAL = 'critical', 'خطر'

    inspection = models.ForeignKey(Inspection, on_delete=models.CASCADE, related_name='items')
    template_item = models.ForeignKey(InspectionTemplateItem, on_delete=models.SET_NULL, null=True,
                                      blank=True, related_name='+')
    system = models.CharField(max_length=20, choices=SYSTEMS)
    name = models.CharField(max_length=120)
    position = models.PositiveIntegerField(default=0)
    condition = models.CharField(max_length=12, choices=Condition.choices, default=Condition.UNCHECKED)
    severity = models.CharField(max_length=10, choices=Severity.choices, blank=True, default='')
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ['position', 'id']


class InspectionPhoto(models.Model):
    """صورة لعطل (item) أو صورة عامة للفحص (item فاضي، زي خدوش الاستلام). التخزين عند المزوّد."""
    inspection = models.ForeignKey(Inspection, on_delete=models.CASCADE, related_name='photos')
    item = models.ForeignKey(InspectionItem, on_delete=models.CASCADE, null=True, blank=True,
                             related_name='photos')
    public_id = models.CharField(max_length=200, blank=True)
    url = models.URLField(max_length=500, blank=True)
    thumb_url = models.URLField(max_length=500, blank=True)
    caption = models.CharField(max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']


class Technician(models.Model):
    """فني الورشة: اسمه وتليفونه وتخصصه وحالته. بيتسندله مهام وأوامر شغل."""
    class Specialty(models.TextChoices):
        GENERAL = 'general', 'عام'
        MECHANIC = 'mechanic', 'ميكانيكا'
        ELECTRIC = 'electric', 'كهرباء'
        BODY = 'body', 'سمكرة ودهان'
        AC = 'ac', 'تكييف'
        DIAGNOSTIC = 'diagnostic', 'فحص وكمبيوتر'
        TYRES = 'tyres', 'كاوتش وبطاريات'

    class Status(models.TextChoices):
        ACTIVE = 'active', 'شغال'
        ON_LEAVE = 'on_leave', 'في أجازة'
        INACTIVE = 'inactive', 'مش شغال'

    name = models.CharField('الاسم', max_length=80, unique=True)
    phone = models.CharField('التليفون', max_length=30, blank=True)
    specialty = models.CharField('التخصص', max_length=20, choices=Specialty.choices,
                                 default=Specialty.GENERAL)
    status = models.CharField('الحالة', max_length=20, choices=Status.choices,
                              default=Status.ACTIVE)
    notes = models.TextField('ملاحظات', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'فني'
        verbose_name_plural = 'الفنيون'

    def __str__(self):
        return self.name


class WorkTask(models.Model):
    """مهمة على أمر شغل: بتتسند لفني أو أكتر، وليها فني مسؤول ووقت بداية ونهاية."""
    class Status(models.TextChoices):
        PENDING = 'pending', 'في الانتظار'
        IN_PROGRESS = 'in_progress', 'شغالة'
        DONE = 'done', 'خلصت'
        CANCELLED = 'cancelled', 'اتلغت'

    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name='tasks')
    title = models.CharField('المهمة', max_length=150)
    notes = models.TextField('ملاحظات', blank=True)
    assignees = models.ManyToManyField(Technician, related_name='tasks', blank=True)
    responsible = models.ForeignKey(Technician, on_delete=models.SET_NULL, null=True, blank=True,
                                    related_name='responsible_tasks')
    status = models.CharField('الحالة', max_length=20, choices=Status.choices,
                              default=Status.PENDING)
    due_at = models.DateTimeField('موعد التسليم المطلوب', null=True, blank=True)
    started_at = models.DateTimeField('بداية الشغل', null=True, blank=True)
    finished_at = models.DateTimeField('نهاية الشغل', null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['status', 'due_at', 'id']
        verbose_name = 'مهمة'
        verbose_name_plural = 'المهام'

    def __str__(self):
        return f'{self.title} ({self.work_order.number})'

    @property
    def is_overdue(self):
        return (self.status in (self.Status.PENDING, self.Status.IN_PROGRESS)
                and self.due_at is not None and self.due_at < timezone.now())


class QualityReview(models.Model):
    """مراجعة جودة على أمر شغل قبل التسليم. التسليم ممنوع من غير مراجعة «مقبول»."""
    class Result(models.TextChoices):
        PASS = 'pass', 'مقبول'
        FAIL = 'fail', 'مرفوض'

    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE,
                                   related_name='quality_reviews')
    result = models.CharField('النتيجة', max_length=10, choices=Result.choices)
    notes = models.TextField('ملاحظات', blank=True)
    reviewer = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                 on_delete=models.SET_NULL, related_name='+')
    reviewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-reviewed_at', '-id']
        verbose_name = 'مراجعة جودة'
        verbose_name_plural = 'مراجعات الجودة'

    def __str__(self):
        return f'{self.work_order.number}: {self.get_result_display()}'


# ------------------------------------------------------------ المحاسبة والمشتريات

class ExpenseCategory(models.Model):
    name = models.CharField('التصنيف', max_length=80, unique=True)
    is_active = models.BooleanField('متاح', default=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'تصنيف مصروف'
        verbose_name_plural = 'تصنيفات المصروفات'

    def __str__(self):
        return self.name


class Expense(models.Model):
    """مصروف يومي. لو اتربط بأمر شغل بيدخل في تكلفته."""
    date = models.DateField('التاريخ', default=timezone.localdate, db_index=True)
    category = models.ForeignKey(ExpenseCategory, on_delete=models.PROTECT, related_name='expenses')
    amount = models.DecimalField('المبلغ', max_digits=10, decimal_places=2)
    method = models.CharField('طريقة الدفع', max_length=10, choices=PayMethod.choices, default=PayMethod.CASH)
    description = models.CharField('البيان', max_length=200, blank=True)
    work_order = models.ForeignKey(WorkOrder, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='expenses', verbose_name='أمر الشغل')
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'مصروف'
        verbose_name_plural = 'المصروفات'


class Supplier(models.Model):
    name = models.CharField('المورد', max_length=120, unique=True)
    phone = models.CharField('التليفون', max_length=30, blank=True)
    address = models.CharField('العنوان', max_length=200, blank=True)
    notes = models.TextField('ملاحظات', blank=True)
    is_active = models.BooleanField('متاح', default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'مورد'
        verbose_name_plural = 'الموردين'

    def __str__(self):
        return self.name


class PurchaseInvoice(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'مسودة'
        RECEIVED = 'received', 'اتستلمت'
        CANCELLED = 'cancelled', 'ملغية'

    number = models.CharField('رقم فاتورة الشراء', max_length=20, unique=True, blank=True)
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='purchases')
    supplier_ref = models.CharField('رقم فاتورة المورد', max_length=60, blank=True)
    date = models.DateField('التاريخ', default=timezone.localdate)
    status = models.CharField('الحالة', max_length=10, choices=Status.choices, default=Status.DRAFT)
    notes = models.TextField('ملاحظات', blank=True)
    received_at = models.DateTimeField('وقت الاستلام', null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-date', '-id']
        verbose_name = 'فاتورة شراء'
        verbose_name_plural = 'فواتير الشراء'

    def __str__(self):
        return self.number

    def save(self, *args, **kwargs):
        if not self.number:
            self.number = next_number(PurchaseInvoice, 'PUR')
        super().save(*args, **kwargs)

    @property
    def total(self):
        return sum((l.total for l in self.lines.all()), Decimal('0')).quantize(Decimal('0.01'))

    @property
    def paid(self):
        return (self.payments.aggregate(t=models.Sum('amount'))['t'] or Decimal('0')).quantize(Decimal('0.01'))

    @property
    def returned_total(self):
        return sum((r.total for r in self.returns.all()), Decimal('0')).quantize(Decimal('0.01'))

    @property
    def balance(self):
        if self.status != self.Status.RECEIVED:
            return Decimal('0.00')
        return (self.total - self.returned_total - self.paid).quantize(Decimal('0.01'))


class PurchaseLine(models.Model):
    purchase = models.ForeignKey(PurchaseInvoice, on_delete=models.CASCADE, related_name='lines')
    part = models.ForeignKey(Part, on_delete=models.PROTECT, related_name='purchase_lines')
    quantity = models.PositiveIntegerField('الكمية', default=1)
    unit_cost = models.DecimalField('سعر الشراء', max_digits=10, decimal_places=2, default=0)

    class Meta:
        ordering = ['id']

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_cost)).quantize(Decimal('0.01'))

    @property
    def returned_qty(self):
        return sum(r.quantity for r in self.returns.all())


class SupplierPayment(models.Model):
    supplier = models.ForeignKey(Supplier, on_delete=models.PROTECT, related_name='payments')
    purchase = models.ForeignKey(PurchaseInvoice, on_delete=models.PROTECT, related_name='payments')
    amount = models.DecimalField('المبلغ', max_digits=10, decimal_places=2)
    method = models.CharField('طريقة الدفع', max_length=10, choices=PayMethod.choices, default=PayMethod.CASH)
    paid_at = models.DateField('التاريخ', default=timezone.localdate, db_index=True)
    note = models.CharField('ملاحظة', max_length=200, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-paid_at', '-id']


class SupplierReturn(models.Model):
    """مرتجع للمورد: بينقص المخزن وبينقص اللي علينا للمورد."""
    purchase = models.ForeignKey(PurchaseInvoice, on_delete=models.PROTECT, related_name='returns')
    line = models.ForeignKey(PurchaseLine, on_delete=models.PROTECT, related_name='returns')
    quantity = models.PositiveIntegerField('الكمية')
    unit_cost = models.DecimalField('سعر الشراء', max_digits=10, decimal_places=2)
    reason = models.CharField('السبب', max_length=200, blank=True)
    returned_at = models.DateField('التاريخ', default=timezone.localdate, db_index=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-returned_at', '-id']

    @property
    def total(self):
        return (Decimal(self.quantity) * Decimal(self.unit_cost)).quantize(Decimal('0.01'))


# ------------------------------------------------------------ الضمان وخدمة ما بعد البيع

class Warranty(models.Model):
    """ضمان على بند أجرة أو قطعة. بيبدأ يوم التسليم وبينتهي بعد المدة."""
    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name='warranties')
    item = models.OneToOneField(WorkOrderItem, null=True, blank=True, on_delete=models.SET_NULL,
                                related_name='warranty')
    part_usage = models.OneToOneField(PartUsage, null=True, blank=True, on_delete=models.SET_NULL,
                                      related_name='warranty')
    description = models.CharField('الضمان على', max_length=200)
    days = models.PositiveIntegerField('المدة (يوم)')
    start_date = models.DateField('بداية الضمان')
    end_date = models.DateField('نهاية الضمان')
    notes = models.CharField('ملاحظات', max_length=200, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['end_date', 'id']
        verbose_name = 'ضمان'
        verbose_name_plural = 'الضمانات'

    def active_on(self, day=None):
        day = day or timezone.localdate()
        return self.start_date <= day <= self.end_date


class WarrantyClaim(models.Model):
    class Decision(models.TextChoices):
        PENDING = 'pending', 'لسه متقرّرش'
        ACCEPTED = 'accepted', 'مقبول'
        REJECTED = 'rejected', 'مرفوض'

    work_order = models.ForeignKey(WorkOrder, on_delete=models.CASCADE, related_name='warranty_claims')
    warranty = models.ForeignKey(Warranty, on_delete=models.PROTECT, related_name='claims')
    complaint = models.TextField('الشكوى', blank=True)
    within_warranty = models.BooleanField('داخل مدة الضمان وقت الشكوى')
    decision = models.CharField('القرار', max_length=10, choices=Decision.choices, default=Decision.PENDING)
    reason = models.TextField('سبب القرار', blank=True)
    decided_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    decided_at = models.DateTimeField(null=True, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                                   on_delete=models.SET_NULL, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        verbose_name = 'مطالبة ضمان'
        verbose_name_plural = 'مطالبات الضمان'
