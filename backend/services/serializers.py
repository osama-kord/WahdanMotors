import re
from urllib.parse import quote

from rest_framework import serializers

from .models import GalleryItem, Service


class ServiceSerializer(serializers.ModelSerializer):
    class Meta:
        model = Service
        fields = ['id', 'name_ar', 'name_en', 'description_ar', 'description_en',
                  'duration_minutes', 'price']


def video_embed_url(url):
    yt = re.search(r'(?:youtube\.com/(?:watch\?v=|shorts/|embed/)|youtu\.be/)([\w-]{11})', url)
    if yt:
        return f'https://www.youtube-nocookie.com/embed/{yt.group(1)}'
    if 'facebook.com' in url or 'fb.watch' in url:
        return f'https://www.facebook.com/plugins/video.php?href={quote(url, safe="")}&show_text=false'
    return ''


class GalleryItemSerializer(serializers.ModelSerializer):
    embed_url = serializers.SerializerMethodField()

    class Meta:
        model = GalleryItem
        fields = ['id', 'kind', 'title_ar', 'title_en', 'image', 'video_url', 'embed_url']

    def get_embed_url(self, obj):
        if obj.kind == GalleryItem.Kind.VIDEO:
            return video_embed_url(obj.video_url)
        return ''