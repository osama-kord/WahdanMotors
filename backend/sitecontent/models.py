from django.db import models

from . import defaults


def _hours_from_workshop():
    from workshop.models import WorkshopSettings

    row = WorkshopSettings.get_solo()
    days = {int(d) for d in row.day_list}
    return [
        {
            'day': d,
            'closed': d not in days,
            'open': str(row.open_time)[:5],
            'close': str(row.close_time)[:5],
        }
        for d in range(7)
    ]


class SiteContent(models.Model):
    """محتوى الموقع العام: صف واحد بس، بيتعدّل من لوحة التحكم.

    العنوان والخريطة في سجل "الموقع". الأيام: 0=الاثنين ... 6=الأحد.
    """

    phone = models.CharField(max_length=20, blank=True)
    whatsapp = models.CharField(max_length=20, blank=True)

    hero_badge_ar = models.CharField(max_length=80, blank=True, default=defaults.HERO['hero_badge_ar'])
    hero_badge_en = models.CharField(max_length=80, blank=True, default=defaults.HERO['hero_badge_en'])
    hero_title_ar = models.CharField(max_length=120, default=defaults.HERO['hero_title_ar'])
    hero_title_en = models.CharField(max_length=120, blank=True, default=defaults.HERO['hero_title_en'])
    hero_highlight_ar = models.CharField(max_length=80, blank=True, default=defaults.HERO['hero_highlight_ar'])
    hero_highlight_en = models.CharField(max_length=80, blank=True, default=defaults.HERO['hero_highlight_en'])
    hero_subtitle_ar = models.CharField(max_length=300, blank=True, default=defaults.HERO['hero_subtitle_ar'])
    hero_subtitle_en = models.CharField(max_length=300, blank=True, default=defaults.HERO['hero_subtitle_en'])

    trust_items = models.JSONField(default=list)
    strip_items = models.JSONField(default=list)
    why_cards = models.JSONField(default=list)
    steps = models.JSONField(default=list)

    spotlight_title_ar = models.CharField(max_length=120, blank=True, default=defaults.SPOTLIGHT['spotlight_title_ar'])
    spotlight_title_en = models.CharField(max_length=120, blank=True, default=defaults.SPOTLIGHT['spotlight_title_en'])
    spotlight_text_ar = models.CharField(max_length=300, blank=True, default=defaults.SPOTLIGHT['spotlight_text_ar'])
    spotlight_text_en = models.CharField(max_length=300, blank=True, default=defaults.SPOTLIGHT['spotlight_text_en'])
    spotlight_bullets = models.JSONField(default=list)

    footer_text_ar = models.CharField(max_length=300, blank=True, default=defaults.FOOTER['footer_text_ar'])
    footer_text_en = models.CharField(max_length=300, blank=True, default=defaults.FOOTER['footer_text_en'])

    hours = models.JSONField(default=list)
    # الموقع جاهز للنشر: لحد ما يتشغّل، البانر التجريبي ظاهر والموقع مش بيتفهرس
    is_published = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'محتوى الموقع'
        verbose_name_plural = 'محتوى الموقع'

    @classmethod
    def get_solo(cls):
        obj = cls.objects.first()
        if obj:
            return obj
        return cls.objects.create(
            trust_items=defaults.TRUST_ITEMS,
            strip_items=defaults.STRIP_ITEMS,
            why_cards=defaults.WHY_CARDS,
            steps=defaults.STEPS,
            spotlight_bullets=defaults.SPOTLIGHT_BULLETS,
            hours=_hours_from_workshop(),
        )
