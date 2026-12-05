"""رسائل الواجهة بلغتين.

الموقع عربي أساسًا وواجهة الإدارة فيها زرار إنجليزي. الرسائل اللي بتوصل
للمستخدم من السيرفر لازم تتبع لغة الواجهة، فبنقرا Accept-Language اللي
الواجهة بتبعته مع كل طلب.

الافتراضي عربي: أي طلب من غير الهيدر (زي الاختبارات أو العميل اللي بيقرا
لينك مقايسة) بيرجع الرسالة العربي زي ما كانت.
"""


def ui_lang(request):
    """'en' لو الواجهة طالبة إنجليزي، وغير كده 'ar'."""
    if request is None:
        return 'ar'
    header = (request.META.get('HTTP_ACCEPT_LANGUAGE') or '').strip()
    if not header:
        return 'ar'
    first = header.split(',')[0].split(';')[0].strip().lower()
    return 'en' if first.startswith('en') else 'ar'


def tr(request, ar, en):
    """الرسالة بلغة الواجهة: عربي (الأساس) أو إنجليزي."""
    return en if ui_lang(request) == 'en' else ar


def request_of(serializer):
    """الـ request من سياق السيريالايزر، أو None لو مفيش."""
    context = getattr(serializer, 'context', None) or {}
    return context.get('request')


class BilingualMessages:
    """خلطة للسيريالايزر: self.msg('عربي', 'English')."""

    def msg(self, ar, en):
        return tr(request_of(self), ar, en)


def apply_field_errors(serializer, field_errors):
    """رسائل الحقول في DRF بتتعرف مرة واحدة على الكلاس، فبنبدّلها لكل طلب

    حسب لغة الواجهة. field_errors شكلة: {field: {key: (عربي, English)}}،
    والقيمة العربي هي الافتراضي اللي في الكلاس.
    """
    if ui_lang(request_of(serializer)) != 'en':
        return
    for field, messages in field_errors.items():
        if field not in serializer.fields:
            continue
        for key, (_ar, en) in messages.items():
            serializer.fields[field].error_messages[key] = en
