from datetime import date

from rest_framework import serializers

from common.i18n import BilingualMessages, request_of, ui_lang
from common.phones import (INVALID_MESSAGE, INVALID_MESSAGE_EN, REQUIRED_MESSAGE,
                           REQUIRED_MESSAGE_EN, InvalidPhone, clean_phone)

from .models import Booking


class BookingSerializer(serializers.ModelSerializer, BilingualMessages):
    """الحجز بياخد بيانات العربية من الفورم، وبيخزّنها كسجل سيارة حقيقي عند الإنشاء."""

    service_name_ar = serializers.CharField(source='service.name_ar', read_only=True)
    service_name_en = serializers.CharField(source='service.name_en', read_only=True)
    vehicle_label = serializers.CharField(source='vehicle.label', read_only=True, default='')
    car_type = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=80)
    car_model = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=80)
    plate_number = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=20)

    class Meta:
        model = Booking
        fields = ['id', 'service', 'service_name_ar', 'service_name_en',
                  'customer_name', 'phone', 'car_type', 'car_model', 'plate_number',
                  'vehicle', 'vehicle_label',
                  'notes', 'preferred_date', 'preferred_time', 'status',
                  'source', 'utm_medium', 'utm_campaign', 'created_at']
        # المصدر بيتسجّل من الـ view بعد تنضيفه وقصّه، فمش بيتراجع هنا (اسم حملة طويل ماينفعش يضيّع حجز)
        read_only_fields = ['id', 'status', 'created_at', 'vehicle', 'source', 'utm_medium', 'utm_campaign']

    def create(self, validated_data):
        car = {key: validated_data.pop(key, '') for key in ('car_type', 'car_model', 'plate_number')}
        booking = super().create(validated_data)
        booking._car = car
        validated_data['_car'] = car
        return booking

    def update(self, instance, validated_data):
        for key in ('car_type', 'car_model', 'plate_number'):
            validated_data.pop(key, None)
        return super().update(instance, validated_data)

    def validate_preferred_date(self, value):
        if value < date.today():
            raise serializers.ValidationError(
                self.msg('لا يمكن الحجز في تاريخ سابق', 'You cannot book a date in the past'))
        return value

    def validate(self, attrs):
        from workshop.availability import check_slot
        day = attrs.get('preferred_date') or getattr(self.instance, 'preferred_date', None)
        slot = attrs.get('preferred_time') or getattr(self.instance, 'preferred_time', None)
        if day and slot and self.instance is None:
            ok, reason = check_slot(day, slot, ui_lang(request_of(self)))
            if not ok:
                raise serializers.ValidationError({'preferred_time': reason})
        return attrs

    def validate_customer_name(self, value):
        v = (value or '').strip()
        if len(v) < 2:
            raise serializers.ValidationError(self.msg('الاسم قصير جدًا', 'The name is too short'))
        if len(v) > 80:
            raise serializers.ValidationError(
                self.msg('الاسم طويل جدًا (٨٠ حرف كحد أقصى)', 'The name is too long (80 characters max)'))
        return v

    def validate_car_type(self, value):
        if value and len(value) > 60:
            raise serializers.ValidationError(
                self.msg('اسم العربية طويل جدًا', 'The car make is too long'))
        return value

    def validate_car_model(self, value):
        if value and len(value) > 60:
            raise serializers.ValidationError(
                self.msg('الموديل طويل جدًا', 'The model is too long'))
        return value

    def validate_plate_number(self, value):
        if value and len(value) > 30:
            raise serializers.ValidationError(
                self.msg('رقم اللوحة طويل جدًا', 'The plate number is too long'))
        return value

    def validate_notes(self, value):
        if value and len(value) > 1000:
            raise serializers.ValidationError(
                self.msg('الملاحظات طويلة جدًا (١٠٠٠ حرف كحد أقصى)',
                         'The notes are too long (1000 characters max)'))
        return value

    def validate_phone(self, value):
        try:
            return clean_phone(value)
        except InvalidPhone as exc:
            ar = str(exc)
            en = REQUIRED_MESSAGE_EN if ar == REQUIRED_MESSAGE else INVALID_MESSAGE_EN
            raise serializers.ValidationError(self.msg(ar, en))


class BookingAdminSerializer(BookingSerializer):
    work_order_id = serializers.IntegerField(source='work_order.id', read_only=True, default=None)
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default=None)

    def validate_status(self, value):
        current = self.instance.status if self.instance is not None else None
        if value == current:
            return value
        if value == Booking.Status.CONVERTED:
            raise serializers.ValidationError(
                self.msg('التحويل لأمر شغل بيتم بزرار «حوّل لأمر شغل» بس.',
                         'Use the “Convert to work order” button to convert a booking.'))
        if current == Booking.Status.CONVERTED:
            raise serializers.ValidationError(
                self.msg('الحجز ده اتحوّل لأمر شغل، فمينفعش تغيّر حالته.',
                         'This booking is already a work order, so its status cannot be changed.'))
        return value

    class Meta(BookingSerializer.Meta):
        fields = BookingSerializer.Meta.fields + ['work_order_id', 'work_order_number']
        read_only_fields = ['id', 'created_at', 'vehicle']
