from django.db import models


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending'
        CONFIRMED = 'confirmed'
        COMPLETED = 'completed'
        CANCELLED = 'cancelled'
        CONVERTED = 'converted'  # اتحوّل لأمر شغل (من زرار التحويل بس)

    service = models.ForeignKey('services.Service', on_delete=models.PROTECT, related_name='bookings')
    customer = models.ForeignKey('customers.Customer', on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    vehicle = models.ForeignKey('workshop.Vehicle', on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    customer_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    notes = models.TextField(blank=True)
    # بيانات العربية زي ما العميل كتبها في فورم الحجز. السجل الرسمي للعربية هو جدول
    # السيارات، ودي نسخة وقت الحجز بنستخدمها لو الحجز مالوش عربية مربوطة وقت التحويل.
    car_type = models.CharField(max_length=60, blank=True, default='')
    car_model = models.CharField(max_length=60, blank=True, default='')
    plate_number = models.CharField(max_length=20, blank=True, default='')
    preferred_date = models.DateField()
    preferred_time = models.TimeField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    # مصدر الحجز: utm_source من لينك الحملة، أو "direct" لو دخل من غير أي باراميتر
    source = models.CharField(max_length=60, blank=True, default='')
    utm_medium = models.CharField(max_length=60, blank=True, default='')
    utm_campaign = models.CharField(max_length=80, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.customer_name} - {self.preferred_date}'