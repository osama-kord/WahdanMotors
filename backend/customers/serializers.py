from rest_framework import serializers

from common.i18n import BilingualMessages
from common.phones import (INVALID_MESSAGE, INVALID_MESSAGE_EN, REQUIRED_MESSAGE,
                           REQUIRED_MESSAGE_EN, InvalidPhone, clean_phone, phone_kind)
from workshop.serializers import VehicleSerializer

from .models import Customer

DUPLICATE_MESSAGE = (
    'الرقم ده متسجل بالفعل للعميل "{name}" — متأكد إنك عايز عميل تاني بنفس الرقم؟'
)
DUPLICATE_MESSAGE_EN = (
    'This number is already registered for customer "{name}" — are you sure you want another '
    'customer with the same number?'
)


class CustomerSerializer(serializers.ModelSerializer, BilingualMessages):
    vehicles = VehicleSerializer(many=True, read_only=True)
    vehicle_count = serializers.IntegerField(source='vehicles.count', read_only=True)

    class Meta:
        model = Customer
        fields = ['id', 'name', 'phone', 'phone_kind', 'phone_needs_review', 'notes',
                  'is_favorite', 'created_at', 'vehicles', 'vehicle_count']
        read_only_fields = ['id', 'created_at', 'phone_kind', 'phone_needs_review']

    phone_kind = serializers.SerializerMethodField()

    def get_phone_kind(self, obj):
        return phone_kind(obj.phone)

    def validate_phone(self, value):
        try:
            return clean_phone(value)
        except InvalidPhone as exc:
            ar = str(exc)
            en = REQUIRED_MESSAGE_EN if ar == REQUIRED_MESSAGE else INVALID_MESSAGE_EN
            raise serializers.ValidationError(self.msg(ar, en))

    def validate(self, attrs):
        attrs = super().validate(attrs)
        phone = attrs.get('phone')
        if not phone:
            return attrs
        others = Customer.objects.filter(phone=phone)
        if self.instance is not None:
            others = others.exclude(pk=self.instance.pk)
        existing = others.order_by('id').first()
        if existing and not self._duplicate_confirmed():
            raise serializers.ValidationError({
                'phone': [self.msg(DUPLICATE_MESSAGE.format(name=existing.name),
                                   DUPLICATE_MESSAGE_EN.format(name=existing.name))],
                'duplicate_customer': {'id': existing.id, 'name': existing.name},
            })
        return attrs

    def _duplicate_confirmed(self):
        value = (self.initial_data or {}).get('confirm_duplicate')
        return value in (True, 1, '1', 'true', 'True', 'yes')
