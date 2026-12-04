from django.db import models


class Service(models.Model):
    name_ar = models.CharField(max_length=120)
    name_en = models.CharField(max_length=120)
    description_ar = models.TextField(blank=True)
    description_en = models.TextField(blank=True)
    duration_minutes = models.PositiveIntegerField(default=60)
    price = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['sort_order', 'id']

    def __str__(self):
        return self.name_ar


class GalleryItem(models.Model):
    class Kind(models.TextChoices):
        PHOTO = 'photo'
        VIDEO = 'video'

    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.PHOTO)
    title_ar = models.CharField(max_length=150)
    title_en = models.CharField(max_length=150, blank=True)
    # الصورة بتتخزن عند مزوّد خارجي (services/storage.py)، مش على السيرفر
    public_id = models.CharField(max_length=255, blank=True)
    url = models.URLField(max_length=500, blank=True)
    thumb_url = models.URLField(max_length=500, blank=True)
    width = models.PositiveIntegerField(null=True, blank=True)
    height = models.PositiveIntegerField(null=True, blank=True)
    video_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', '-created_at']

    def __str__(self):
        return self.title_ar