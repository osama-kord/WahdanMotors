from rest_framework import serializers

from workshop.serializers import VehicleSerializer

from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    vehicles = VehicleSerializer(many=True, read_only=True)
    vehicle_count = serializers.IntegerField(source='vehicles.count', read_only=True)

    class Meta:
        model = Customer
        fields = ['id', 'name', 'phone', 'notes', 'is_favorite', 'created_at',
                  'vehicles', 'vehicle_count']
        read_only_fields = ['id', 'created_at']

    def validate_phone(self, value):
        cleaned = value.replace(' ', '').replace('-', '')
        if not cleaned.isdigit() or len(cleaned) < 10:
            raise serializers.ValidationError('رقم الهاتف غير صحيح')
        return cleaned
