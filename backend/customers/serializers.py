from rest_framework import serializers

from common.phones import InvalidPhone, clean_phone, phone_kind
from workshop.serializers import VehicleSerializer

from .models import Customer

DUPLICATE_MESSAGE = (
    'الرقم ده متسجل بالفعل للعميل "{name}" — متأكد إنك عايز عميل تاني بنفس الرقم؟'
)


class CustomerSerializer(serializers.ModelSerializer):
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
            raise serializers.ValidationError(str(exc))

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
                'phone': [DUPLICATE_MESSAGE.format(name=existing.name)],
                'duplicate_customer': {'id': existing.id, 'name': existing.name},
            })
        return attrs

    def _duplicate_confirmed(self):
        value = (self.initial_data or {}).get('confirm_duplicate')
        return value in (True, 1, '1', 'true', 'True', 'yes')
