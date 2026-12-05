import re

from rest_framework import serializers

from common.i18n import BilingualMessages, ui_lang
from common.phones import INVALID_MESSAGE, normalize_phone

from .models import SiteContent

TIME_RE = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')

TEXT_FIELDS = [
    'hero_badge_ar', 'hero_badge_en', 'hero_title_ar', 'hero_title_en',
    'hero_highlight_ar', 'hero_highlight_en', 'hero_subtitle_ar', 'hero_subtitle_en',
    'spotlight_title_ar', 'spotlight_title_en', 'spotlight_text_ar', 'spotlight_text_en',
    'footer_text_ar', 'footer_text_en',
]


def _clean_list(value, keys, required, max_items, label, lang='ar'):
    """قايمة عناصر نصية: كل عنصر dict مفاتيحه معروفة، والعربي مطلوب."""
    def t(ar, en):
        return en if lang == 'en' else ar

    if not isinstance(value, list):
        raise serializers.ValidationError(t(f'{label[0]}: القائمة مش بالشكل الصحيح',
                                            f'{label[1]}: the list is not in the right format'))
    if len(value) > max_items:
        raise serializers.ValidationError(t(f'{label[0]}: الحد الأقصى {max_items} عناصر',
                                            f'{label[1]}: a maximum of {max_items} items'))
    out = []
    for item in value:
        if not isinstance(item, dict):
            raise serializers.ValidationError(t(f'{label[0]}: عنصر مش صحيح',
                                                f'{label[1]}: invalid item'))
        row = {k: str(item.get(k) or '').strip()[:300] for k in keys}
        if not any(row.values()):
            continue
        if not row[required]:
            raise serializers.ValidationError(t(f'{label[0]}: الصيغة العربي مطلوبة في كل عنصر',
                                                f'{label[1]}: the Arabic text is required in every item'))
        out.append(row)
    return out


class SiteContentSerializer(serializers.ModelSerializer, BilingualMessages):
    class Meta:
        model = SiteContent
        fields = [*TEXT_FIELDS, 'trust_items', 'strip_items', 'why_cards',
                  'steps', 'spotlight_bullets', 'is_published', 'updated_at']
        read_only_fields = ['updated_at']

    def _clean(self, value, keys, required, max_items, label_ar, label_en):
        return _clean_list(value, keys, required, max_items, (label_ar, label_en), self._lang)

    @property
    def _lang(self):
        return ui_lang(self.context.get('request'))

    def validate_hero_title_ar(self, value):
        if not value.strip():
            raise serializers.ValidationError(
                self.msg('العنوان الرئيسي مطلوب', 'The main title is required'))
        return value.strip()

    def validate_trust_items(self, value):
        return self._clean(value, ['ar', 'en'], 'ar', 6, 'نقاط الثقة', 'trust points')

    def validate_strip_items(self, value):
        return self._clean(value, ['ar', 'en'], 'ar', 4, 'الشريط', 'the bar')

    def validate_steps(self, value):
        return self._clean(value, ['ar', 'en'], 'ar', 6, 'الخطوات', 'steps')

    def validate_spotlight_bullets(self, value):
        return self._clean(value, ['ar', 'en'], 'ar', 6, 'نقاط الفحص', 'inspection points')

    def validate_why_cards(self, value):
        return self._clean(value, ['title_ar', 'title_en', 'desc_ar', 'desc_en'], 'title_ar', 6,
                           'كروت المميزات', 'feature cards')
