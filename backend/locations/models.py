from django.db import models


class Location(models.Model):
    name_ar = models.CharField(max_length=150)
    name_en = models.CharField(max_length=150, blank=True)
    address_ar = models.TextField()
    address_en = models.TextField(blank=True)
    phone = models.CharField(max_length=20, blank=True)
    whatsapp = models.CharField(max_length=20, blank=True)
    latitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    longitude = models.DecimalField(max_digits=9, decimal_places=6, null=True, blank=True)
    google_maps_url = models.URLField(blank=True)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['sort_order', '-created_at']
        verbose_name = 'الموقع'
        verbose_name_plural = 'المواقع'

    def __str__(self):
        return self.name_ar

    @property
    def embed_url(self):
        if self.latitude is not None and self.longitude is not None:
            return (
                'https://maps.google.com/maps'
                f'?q={self.latitude},{self.longitude}&z=15&output=embed'
            )
        query = self.address_en or self.address_ar or self.name_en or self.name_ar
        if query:
            from urllib.parse import quote_plus
            return f'https://maps.google.com/maps?q={quote_plus(query)}&output=embed'
        return ''
