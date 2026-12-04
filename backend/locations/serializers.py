from rest_framework import serializers

from common.phones import InvalidPhone, clean_phone

from .models import Location


class LocationSerializer(serializers.ModelSerializer):
    embed_url = serializers.SerializerMethodField()
    name = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()

    class Meta:
        model = Location
        fields = [
            'id', 'name', 'name_ar', 'name_en', 'address', 'address_ar', 'address_en',
            'phone', 'whatsapp', 'latitude', 'longitude', 'google_maps_url', 'embed_url',
            'is_active', 'sort_order', 'created_at',
        ]
        read_only_fields = ['id', 'created_at']

    def get_name(self, obj):
        lang = self.context.get('lang') or 'ar'
        return obj.name_en if lang == 'en' and obj.name_en else obj.name_ar

    def get_address(self, obj):
        lang = self.context.get('lang') or 'ar'
        return obj.address_en if lang == 'en' and obj.address_en else obj.address_ar

    def get_embed_url(self, obj):
        return obj.embed_url

    def validate_phone(self, value):
        try:
            return clean_phone(value, allow_blank=True)
        except InvalidPhone as exc:
            raise serializers.ValidationError(str(exc))

    def validate_whatsapp(self, value):
        return self.validate_phone(value)
