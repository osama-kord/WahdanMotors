from rest_framework import serializers

from .models import (Invoice, InvoiceLine, Part, PartUsage, StockMovement, Vehicle,
                     WorkOrder, WorkOrderItem)


class VehicleSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    label = serializers.CharField(read_only=True)
    open_work_order = serializers.SerializerMethodField()
    service_due = serializers.SerializerMethodField()

    class Meta:
        model = Vehicle
        fields = ['id', 'customer', 'customer_name', 'label', 'make', 'model', 'year',
                  'plate_number', 'vin', 'color', 'mileage', 'last_service_mileage',
                  'next_maintenance_date', 'notes', 'open_work_order', 'service_due',
                  'created_at']
        read_only_fields = ['id', 'created_at']

    def get_service_due(self, obj):
        """سبب استحقاق الصيانة: بالتاريخ و/أو بالكيلومترات، حسب فاصل الصيانة في الإعدادات."""
        from datetime import timedelta

        from django.utils import timezone

        from .models import WorkshopSettings

        today = timezone.localdate()
        settings_obj = WorkshopSettings.get_solo()
        months = settings_obj.service_interval_months or 6
        interval_km = settings_obj.service_interval_km or 0

        reasons = []
        date_due = obj.next_maintenance_date is not None and obj.next_maintenance_date <= today
        if date_due:
            reasons.append('date')
        elif obj.next_maintenance_date and obj.next_maintenance_date <= today + timedelta(days=30):
            reasons.append('soon')

        km_due = False
        km_left = None
        if interval_km and obj.last_service_mileage is not None and obj.mileage is not None:
            km_left = (obj.last_service_mileage + interval_km) - obj.mileage
            if km_left <= 0:
                km_due = True
                reasons.append('km')

        return {
            'reasons': reasons,
            'date_due': date_due,
            'km_due': km_due,
            'km_left': km_left,
            'interval_months': months,
            'interval_km': interval_km,
        }

    def get_open_work_order(self, obj):
        """أمر الشغل المفتوح على العربية دي، لو فيه — عشان يبان إنها في الورشة."""
        orders = [
            wo for wo in obj.work_orders.all()
            if wo.status not in (WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED)
        ]
        if not orders:
            return None
        latest = max(orders, key=lambda wo: wo.opened_at)
        return {
            'number': latest.number,
            'status': latest.status,
            'status_label': latest.get_status_display(),
        }


class PartSerializer(serializers.ModelSerializer):
    low_stock = serializers.BooleanField(read_only=True)
    stock_value = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Part
        fields = ['id', 'code', 'name_ar', 'name_en', 'unit', 'cost_price', 'sale_price',
                  'stock_qty', 'reorder_level', 'location', 'is_active', 'low_stock',
                  'stock_value', 'created_at']
        read_only_fields = ['id', 'created_at']


class StockMovementSerializer(serializers.ModelSerializer):
    part_name = serializers.CharField(source='part.name_ar', read_only=True)
    work_order_number = serializers.SerializerMethodField()

    class Meta:
        model = StockMovement
        fields = ['id', 'part', 'part_name', 'kind', 'quantity', 'reason', 'work_order',
                  'work_order_number', 'created_at']
        read_only_fields = ['id', 'created_at']

    def get_work_order_number(self, obj):
        return obj.work_order.number if obj.work_order_id else None


class WorkOrderItemSerializer(serializers.ModelSerializer):
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = WorkOrderItem
        fields = ['id', 'work_order', 'service', 'description', 'quantity', 'unit_price', 'total']
        read_only_fields = ['id']


class PartUsageSerializer(serializers.ModelSerializer):
    part_name = serializers.CharField(source='part.name_ar', read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = PartUsage
        fields = ['id', 'work_order', 'part', 'part_name', 'quantity', 'unit_price', 'total']
        read_only_fields = ['id']

    def validate(self, attrs):
        part = attrs.get('part') or getattr(self.instance, 'part', None)
        qty = attrs.get('quantity') or getattr(self.instance, 'quantity', 1)
        if self.instance is None and part and part.stock_qty < qty:
            raise serializers.ValidationError(
                {'quantity': f'الرصيد المتاح {part.stock_qty} فقط'}
            )
        return attrs


class WorkOrderSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    items = WorkOrderItemSerializer(many=True, read_only=True)
    part_usages = PartUsageSerializer(many=True, read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    labor_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    parts_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    invoice_count = serializers.IntegerField(source='invoices.count', read_only=True)

    class Meta:
        model = WorkOrder
        fields = ['id', 'number', 'customer', 'customer_name', 'customer_phone', 'vehicle',
                  'vehicle_label', 'booking', 'status', 'status_label', 'technician', 'mileage_in',
                  'complaint', 'diagnosis', 'notes', 'discount', 'tax_rate', 'opened_at',
                  'closed_at', 'items', 'part_usages', 'labor_total', 'parts_total', 'subtotal',
                  'tax_amount', 'total', 'invoice_count']
        read_only_fields = ['id', 'number', 'opened_at', 'closed_at']


class InvoiceLineSerializer(serializers.ModelSerializer):
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = InvoiceLine
        fields = ['id', 'invoice', 'description', 'quantity', 'unit_price', 'total']
        read_only_fields = ['id']


class InvoiceSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_phone = serializers.CharField(source='customer.phone', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default='')
    lines = InvoiceLineSerializer(many=True, read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    subtotal = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    tax_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)

    class Meta:
        model = Invoice
        fields = ['id', 'number', 'public_token', 'work_order', 'work_order_number', 'customer', 'customer_name',
                  'customer_phone', 'vehicle', 'vehicle_label', 'issued_at', 'due_at', 'status',
                  'status_label', 'tax_rate', 'discount', 'amount_paid', 'notes', 'lines',
                  'subtotal', 'tax_amount', 'total', 'balance', 'created_at']
        read_only_fields = ['id', 'number', 'created_at']
