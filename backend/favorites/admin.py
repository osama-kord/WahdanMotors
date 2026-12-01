from django.contrib import admin

from .models import Favorite


@admin.register(Favorite)
class FavoriteAdmin(admin.ModelAdmin):
    list_display = ['name', 'phone', 'car_type', 'car_model', 'plate_number', 'created_at']
    search_fields = ['name', 'phone', 'plate_number']
    list_filter = ['car_type']
