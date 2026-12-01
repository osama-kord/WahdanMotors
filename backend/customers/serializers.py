from rest_framework import serializers

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = ['id', 'name', 'phone', 'car_type', 'car_model', 'plate_number',
                  'notes', 'next_maintenance_date', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_phone(self, value):
        cleaned = value.replace(' ', '').replace('-', '')
        if not cleaned.isdigit() or len(cleaned) < 10:
            raise serializers.ValidationError('رقم الهاتف غير صحيح')
        return cleaned