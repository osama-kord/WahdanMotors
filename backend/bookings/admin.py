from django.contrib import admin

from .models import Booking


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ['customer_name', 'phone', 'service', 'preferred_date',
                    'preferred_time', 'status', 'created_at']
    list_filter = ['status', 'preferred_date', 'service']
    list_editable = ['status']
    search_fields = ['customer_name', 'phone', 'vehicle__plate_number']