from django.contrib import admin

from .models import (Invoice, InvoiceLine, Part, PartUsage, StockMovement, Vehicle,
                     WorkOrder, WorkOrderItem, WorkshopSettings)


class WorkOrderItemInline(admin.TabularInline):
    model = WorkOrderItem
    extra = 1


class PartUsageInline(admin.TabularInline):
    model = PartUsage
    extra = 1
    autocomplete_fields = ['part']


@admin.register(Vehicle)
class VehicleAdmin(admin.ModelAdmin):
    list_display = ('make', 'model', 'year', 'plate_number', 'customer', 'mileage', 'next_maintenance_date')
    search_fields = ('make', 'model', 'plate_number', 'customer__name', 'customer__phone')
    list_filter = ('make',)


@admin.register(Part)
class PartAdmin(admin.ModelAdmin):
    list_display = ('code', 'name_ar', 'stock_qty', 'reorder_level', 'sale_price', 'location', 'is_active')
    search_fields = ('code', 'name_ar', 'name_en')
    list_filter = ('is_active',)


@admin.register(WorkOrder)
class WorkOrderAdmin(admin.ModelAdmin):
    list_display = ('number', 'customer', 'vehicle', 'status', 'technician', 'opened_at')
    list_filter = ('status',)
    search_fields = ('number', 'customer__name', 'customer__phone', 'vehicle__plate_number')
    inlines = [WorkOrderItemInline, PartUsageInline]


class InvoiceLineInline(admin.TabularInline):
    model = InvoiceLine
    extra = 1


@admin.register(Invoice)
class InvoiceAdmin(admin.ModelAdmin):
    list_display = ('number', 'customer', 'work_order', 'issued_at', 'status', 'amount_paid')
    list_filter = ('status',)
    search_fields = ('number', 'customer__name')
    inlines = [InvoiceLineInline]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'part', 'kind', 'quantity', 'reason')
    list_filter = ('kind',)


admin.site.register(WorkshopSettings)
