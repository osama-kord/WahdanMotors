import re
from urllib.parse import quote

from rest_framework import serializers

from common.i18n import BilingualMessages

from . import storage
from .models import GalleryItem, Service


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ['id', 'name_ar', 'name_en', 'description_ar', 'description_en',
                  'duration_minutes', 'price']


class AdminServiceSerializer(ServiceSerializer):
    class Meta(ServiceSerializer.Meta):
        fields = ServiceSerializer.Meta.fields + ['is_active']
        extra_kwargs = {
            'price': {'min_value': 0, 'error_messages': {
                'min_value': 'السعر مينفعش يكون بالسالب', 'invalid': 'السعر لازم يكون رقم'}},
            'duration_minutes': {'min_value': 1, 'error_messages': {
                'min_value': 'المدة لازم تكون دقيقة على الأقل', 'invalid': 'المدة لازم تكون رقم صحيح'}},
            'name_en': {'required': False, 'allow_blank': True},
        }


def video_embed_url(url):
    yt = re.search(r'(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)([\w-]{11})', url)
    if yt:
        return f'https://www.youtube-nocookie.com/embed/{yt.group(1)}'
    if 'facebook.com' in url or 'fb.watch' in url:
        return f'https://www.facebook.com/plugins/video.php?href={quote(url, safe="")}&show_text=false'
    return ''


class GalleryItemSerializer(serializers.ModelSerializer, BilingualMessages):
    embed_url = serializers.SerializerMethodField()
    image = serializers.ImageField(write_only=True, required=False)

    class Meta:
        model = GalleryItem
        fields = ['id', 'kind', 'title_ar', 'title_en', 'image', 'url', 'thumb_url', 'width', 'height',
                  'video_url', 'embed_url', 'is_active', 'sort_order']
        read_only_fields = ['url', 'thumb_url', 'width', 'height']

    def get_embed_url(self, obj):
        if obj.kind == GalleryItem.Kind.VIDEO:
            return video_embed_url(obj.video_url)
        return ''

    def _store(self, validated):
        """يرفع الصورة (لو اتبعتت) عبر دالة التخزين الوحيدة ويحط بياناتها."""
        file = validated.pop('image', None)
        if file is None:
            return None
        try:
            return storage.upload_image(file)
        except storage.StorageNotConfigured:
            raise serializers.ValidationError({'image': self.msg(
                'رفع الصور لسه مش متفعّل. لازم نوصّل خدمة تخزين الصور الأول.',
                'Photo upload is not enabled yet. Photo storage has to be connected first.')})
        except storage.StorageError as exc:
            raise serializers.ValidationError({'image': str(exc)})

    def validate(self, attrs):
        if not self.instance and attrs.get('kind', 'photo') == GalleryItem.Kind.PHOTO and 'image' not in attrs:
            raise serializers.ValidationError(
                {'image': self.msg('اختار صورة', 'Choose a photo')})
        return attrs

    def create(self, validated):
        stored = self._store(validated)
        if stored:
            validated.update(stored)
        if 'is_active' not in self.initial_data:  # فورم multipart بيعتبر الناقص False
            validated['is_active'] = True
        return super().create(validated)

    def update(self, instance, validated):
        old = instance.public_id
        stored = self._store(validated)
        if stored:
            validated.update(stored)
        obj = super().update(instance, validated)
        if stored and old and old != stored.get('public_id'):
            storage.delete_image(old)
        return obj
