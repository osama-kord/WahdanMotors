import re

from rest_framework import serializers

from common.phones import INVALID_MESSAGE, normalize_phone

from .models import SiteContent

TIME_RE = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')

TEXT_FIELDS = [
    'hero_badge_ar', 'hero_badge_en', 'hero_title_ar', 'hero_title_en',
    'hero_highlight_ar', 'hero_highlight_en', 'hero_subtitle_ar', 'hero_subtitle_en',
    'spotlight_title_ar', 'spotlight_title_en', 'spotlight_text_ar', 'spotlight_text_en',
    'footer_text_ar', 'footer_text_en',
]


def _clean_list(value, keys, required, max_items, label):
    """قايمة عناصر نصية: كل عنصر dict مفاتيحه معروفة، والعربي مطلوب."""
    if not isinstance(value, list):
        raise serializers.ValidationError(f'{label}: القائمة مش بالشكل الصحيح')
    if len(value) > max_items:
        raise serializers.ValidationError(f'{label}: الحد الأقصى {max_items} عناصر')
    out = []
    for item in value:
        if not isinstance(item, dict):
            raise serializers.ValidationError(f'{label}: عنصر مش صحيح')
        row = {k: str(item.get(k) or '').strip()[:300] for k in keys}
        if not any(row.values()):
            continue
        if not row[required]:
            raise serializers.ValidationError(f'{label}: الصيغة العربي مطلوبة في كل عنصر')
        out.append(row)
    return out


class SiteContentSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteContent
        fields = ['phone', 'whatsapp', *TEXT_FIELDS, 'trust_items', 'strip_items', 'why_cards',
                  'steps', 'spotlight_bullets', 'hours', 'is_published', 'updated_at']
        read_only_fields = ['updated_at']

    def _phone(self, value):
        value = (value or '').strip()
        if not value:
            return ''
        canonical = normalize_phone(value)
        if not canonical:
            raise serializers.ValidationError(INVALID_MESSAGE)
        return canonical

    def validate_phone(self, value):
        return self._phone(value)

    def validate_whatsapp(self, value):
        return self._phone(value)

    def validate_hero_title_ar(self, value):
        if not value.strip():
            raise serializers.ValidationError('العنوان الرئيسي مطلوب')
        return value.strip()

    def validate_trust_items(self, value):
        return _clean_list(value, ['ar', 'en'], 'ar', 6, 'نقاط الثقة')

    def validate_strip_items(self, value):
        return _clean_list(value, ['ar', 'en'], 'ar', 4, 'الشريط')

    def validate_steps(self, value):
        return _clean_list(value, ['ar', 'en'], 'ar', 6, 'الخطوات')

    def validate_spotlight_bullets(self, value):
        return _clean_list(value, ['ar', 'en'], 'ar', 6, 'نقاط الفحص')

    def validate_why_cards(self, value):
        return _clean_list(value, ['title_ar', 'title_en', 'desc_ar', 'desc_en'], 'title_ar', 6, 'كروت المميزات')

    def validate_hours(self, value):
        if not isinstance(value, list) or len(value) != 7:
            raise serializers.ValidationError('مواعيد العمل لازم تغطي الأيام السبعة')
        out = []
        for d in range(7):
            row = next((r for r in value if isinstance(r, dict) and r.get('day') == d), None)
            if row is None:
                raise serializers.ValidationError('مواعيد العمل لازم تغطي الأيام السبعة')
            closed = bool(row.get('closed'))
            open_, close = str(row.get('open') or ''), str(row.get('close') or '')
            if not closed:
                if not (TIME_RE.match(open_) and TIME_RE.match(close)):
                    raise serializers.ValidationError('اكتب الساعات بشكل صحيح (مثال 09:00)')
                if open_ >= close:
                    raise serializers.ValidationError('وقت الفتح لازم يكون قبل وقت الإغلاق')
            out.append({'day': d, 'closed': closed, 'open': open_, 'close': close})
        return out
