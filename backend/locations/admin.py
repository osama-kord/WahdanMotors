from django.contrib import admin

from .models import Location


@admin.register(Location)
class LocationAdmin(admin.ModelAdmin):
    list_display = ['name_ar', 'phone', 'is_active', 'sort_order', 'created_at']
    list_editable = ['is_active', 'sort_order']
    list_filter = ['is_active']
    search_fields = ['name_ar', 'name_en', 'address_ar', 'phone']
