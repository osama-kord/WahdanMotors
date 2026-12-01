from django.db import models


class Customer(models.Model):
    name = models.CharField(max_length=120)
    phone = models.CharField(max_length=20)
    car_type = models.CharField(max_length=80)
    car_model = models.CharField(max_length=80)
    plate_number = models.CharField(max_length=20, blank=True)
    notes = models.TextField(blank=True)
    next_maintenance_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']

    def __str__(self):
        return f'{self.name} - {self.phone}'