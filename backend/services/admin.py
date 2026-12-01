from django.contrib import admin

from .models import GalleryItem, Service


@admin.register(Service)
class ServiceAdmin(admin.ModelAdmin):
    list_display = ['name_ar', 'name_en', 'duration_minutes', 'price', 'is_active', 'sort_order']
    list_editable = ['is_active', 'sort_order']


@admin.register(GalleryItem)
class GalleryItemAdmin(admin.ModelAdmin):
    list_display = ['title_ar', 'kind', 'is_active', 'sort_order', 'created_at']
    list_filter = ['kind', 'is_active']
    list_editable = ['is_active', 'sort_order']