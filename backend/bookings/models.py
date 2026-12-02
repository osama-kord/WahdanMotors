from django.db import models


class Booking(models.Model):
    class Status(models.TextChoices):
        PENDING = 'pending'
        CONFIRMED = 'confirmed'
        COMPLETED = 'completed'
        CANCELLED = 'cancelled'

    service = models.ForeignKey('services.Service', on_delete=models.PROTECT, related_name='bookings')
    customer = models.ForeignKey('customers.Customer', on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    vehicle = models.ForeignKey('workshop.Vehicle', on_delete=models.SET_NULL, null=True, blank=True, related_name='bookings')
    customer_name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    car_type = models.CharField(max_length=80)
    car_model = models.CharField(max_length=80)
    plate_number = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    preferred_date = models.DateField()
    preferred_time = models.TimeField()
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.customer_name} - {self.preferred_date}'