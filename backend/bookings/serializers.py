from datetime import date

from rest_framework import serializers

from .models import Booking


class BookingSerializer(serializers.ModelSerializer):
    service_name_ar = serializers.CharField(source='service.name_ar', read_only=True)
    service_name_en = serializers.CharField(source='service.name_en', read_only=True)

    class Meta:
        model = Booking
        fields = ['id', 'service', 'service_name_ar', 'service_name_en',
                  'customer_name', 'phone', 'car_type', 'car_model', 'plate_number',
                  'notes', 'preferred_date', 'preferred_time', 'status', 'created_at']
        read_only_fields = ['id', 'status', 'created_at']

    def validate_preferred_date(self, value):
        if value < date.today():
            raise serializers.ValidationError('لا يمكن الحجز في تاريخ سابق')
        return value

    def validate_phone(self, value):
        cleaned = value.replace(' ', '').replace('-', '')
        if not cleaned.isdigit() or len(cleaned) < 10:
            raise serializers.ValidationError('رقم الهاتف غير صحيح')
        return cleaned


class BookingAdminSerializer(BookingSerializer):
    class Meta(BookingSerializer.Meta):
        read_only_fields = ['id', 'created_at']