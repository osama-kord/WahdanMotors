from django.contrib import admin

from .models import Customer


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = ['name', 'phone', 'car_type', 'car_model', 'plate_number', 'next_maintenance_date']
    search_fields = ['name', 'phone', 'plate_number']
    list_filter = ['car_type', 'next_maintenance_date']