"""الوضع البسيط: الإضافات الاختيارية اللي بتتفتح من الإعدادات.

كل إضافة ليها مفتاح في إعدادات الورشة (صف واحد على السيرفر، فالحالة بتتحفظ بعد الريلود
وبتتطبق على كل المديرين مش على المتصفح اللي غيّرها بس)، واسم ووصف قصير بالعربي والإنجليزي.
الإضافة المقفولة بتختفي من قائمة لوحة التحكم، والـAPI بتاعها بيرفض الوصول برسالة واضحة.

gate = 'write': القراءة شغالة والكتابة ممنوعة (المقايسات، الفحص، الفنيين، الحسابات، الضمان).
gate = 'all': كل حاجة ممنوعة والإضافة مقفولة (الحملات: ماينفعش ترجع قايمة فاضية شكلها بيانات مكسورة).

عشان تضيف إضافة جديدة: زوّد مفتاح هنا + BooleanField في WorkshopSettings + migration،
ولو ليها API خاص زوّد مسارها في routes. شاشة الإعدادات والقائمة بيقروا الحالة والوصف من هنا.
"""
import re

from django.http import JsonResponse
from rest_framework import status as http, views
from rest_framework.response import Response

from audit import logger as audit
from audit.models import AuditLog
from common.i18n import tr
from common.permissions import IsAdminUser, IsStaffUser

_P = r'^/api/admin/'
SAFE = ('GET', 'HEAD', 'OPTIONS')

# ترتيب الشاشة في الإعدادات = ترتيب السجل هنا
ADDON_LIST = [
    {
        'key': 'campaigns',
        'field': 'addon_campaigns',
        'ar': 'الحملات',
        'en': 'Campaigns',
        'ar_desc': 'شاشة بتوريك كل حملة إعلانية جابت كام حجز، وكام منهم بقى أمر شغل، وكام جنيه اتفوتر منها.',
        'en_desc': 'Shows how many bookings, work orders and invoiced pounds each ad campaign brought in.',
        'gate': 'all',
        'routes': [_P + r'campaigns/'],
    },
    {
        'key': 'quotations',
        'field': 'addon_quotations',
        'ar': 'المقايسات',
        'en': 'Quotations',
        'ar_desc': 'عرض سعر للعميل قبل الشغل بنسخ وموافقة بند بند، ولينك يبعته للعميل.',
        'en_desc': 'Priced quotes for the customer before work, with versions, per-line approval and a share link.',
        'gate': 'write',
        'routes': [_P + r'quotations/'],
    },
    {
        'key': 'inspections',
        'field': 'addon_inspections',
        'ar': 'الفحص والتشخيص',
        'en': 'Inspection',
        'ar_desc': 'قوائم فحص وصور ولينك تقرير للعميل.',
        'en_desc': 'Checklists, photos and a shareable report link.',
        'gate': 'write',
        'routes': [_P + r'inspection(s|-templates)/'],
    },
    {
        'key': 'technicians',
        'field': 'addon_technicians',
        'ar': 'الفنيين والمهام',
        'en': 'Technicians and tasks',
        'ar_desc': 'فنيين ومهام على أمر الشغل ومراجعة جودة قبل التسليم، ولازم المهام تتقفل قبل التسليم.',
        'en_desc': 'Technicians, tasks per work order and a quality review before delivery. Open tasks block delivery.',
        'gate': 'write',
        'routes': [_P + r'(technicians|tasks)/', _P + r'work-orders/\d+/(tasks|quality)/'],
    },
    {
        'key': 'accounting',
        'field': 'addon_accounting',
        'ar': 'الحسابات والمشتريات',
        'en': 'Accounts and purchases',
        'ar_desc': 'مصروفات وموردين وفواتير شراء وربح كل أمر شغل.',
        'en_desc': 'Expenses, suppliers, purchase invoices and profit per work order.',
        'gate': 'write',
        'routes': [_P + r'(expense-categories|expenses|suppliers|purchases|accounting)/'],
    },
    {
        'key': 'warranty',
        'field': 'addon_warranty',
        'ar': 'الضمان وما بعد البيع',
        'en': 'Warranty',
        'ar_desc': 'مدة ضمان على الشغل والقطع، وربط الشكاوى بأمر سابق، وقرار قبول أو رفض المطالبة.',
        'en_desc': 'Warranty periods on labour and parts, linking complaints to earlier jobs, and accept or reject decisions.',
        'gate': 'write',
        'routes': [_P + r'(warranties|warranty-claims)/', _P + r'work-orders/\d+/(warranty|link-origin|warranty-claims)/'],
    },
    {
        'key': 'stats',
        'field': 'addon_stats',
        'ar': 'الإحصائيات',
        'en': 'Statistics',
        'ar_desc': 'شاشة أرقام الورشة: الإيراد، أكتر خدمة وقطعة، والعملاء اللي بيرجعوا.',
        'en_desc': 'The workshop numbers screen: revenue, top services and parts, returning customers.',
        'gate': 'write',
        'routes': [],
    },
    {
        'key': 'audit',
        'field': 'addon_audit',
        'ar': 'سجل المراجعة',
        'en': 'Audit log',
        'ar_desc': 'شاشة بتعرض مين عمل إيه ومتى. التسجيل شغال دايمًا حتى لو الشاشة مقفولة.',
        'en_desc': 'A screen showing who did what and when. Recording always continues even while the screen is hidden.',
        'gate': 'write',
        'routes': [],
    },
]

BY_KEY = {f['key']: f for f in ADDON_LIST}
ADDONS_EN = {f['key']: f['en'] for f in ADDON_LIST}
ADDONS = {f['key']: (f['field'], f['ar']) for f in ADDON_LIST}
ROUTES = [(f['key'], rx) for f in ADDON_LIST for rx in f['routes']]
# المسارات مترجمة مرة واحدة عشان الفحص يبقى سريع
COMPILED = [(f['key'], [re.compile(rx) for rx in f['routes']]) for f in ADDON_LIST if f['routes']]


def spec(key):
    """وصف الإضافة، أو None لو مش موجودة."""
    return BY_KEY.get(key)


def enabled(key):
    """حالة الإضافة من إعدادات الورشة (الافتراضي: مقفولة)."""
    from .models import WorkshopSettings
    return bool(getattr(WorkshopSettings.get_solo(), BY_KEY[key]['field']))


def flags():
    """{key: on/off} لكل الإضافات."""
    from .models import WorkshopSettings
    s = WorkshopSettings.get_solo()
    return {f['key']: bool(getattr(s, f['field'])) for f in ADDON_LIST}


def catalog():
    """كل الإضافات باسمها ووصفها وحالتها — شاشة الإعدادات بتبني منها القايمة."""
    state = flags()
    return [
        {'key': f['key'], 'ar': f['ar'], 'en': f['en'], 'ar_desc': f['ar_desc'], 'en_desc': f['en_desc'],
         'gate': f['gate'], 'on': state[f['key']]}
        for f in ADDON_LIST
    ]


def addon_for_path(path):
    """مفتاح الإضافة اللي المسار ده بتاعها، أو None."""
    for key, patterns in COMPILED:
        if any(rx.match(path) for rx in patterns):
            return key
    return None


def off_message(request, f):
    """رسالة «مقفولة» بلغة الواجهة."""
    return tr(request,
              f'إضافة «{f["ar"]}» مقفولة. شغّلها من الإعدادات الأول.',
              f'The “{f["en"]}” add-on is off. Turn it on from Settings first.')


class AddonGateMiddleware:
    """بيمنع الوصول لإضافة مقفولة ويرد برسالة واضحة بدل بيانات فاضية أو شاشة مكسورة."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path.startswith('/api/admin/'):
            key = addon_for_path(request.path)
            if key and not enabled(key):
                f = BY_KEY[key]
                if f['gate'] == 'write' and request.method in SAFE:
                    return self.get_response(request)
                return JsonResponse({'detail': off_message(request, f), 'code': 'feature_off', 'addon': key},
                                    status=403, json_dumps_params={'ensure_ascii': False})
        return self.get_response(request)


class AddonsView(views.APIView):
    """GET: حالة الإضافات ووصفها (أي موظف). PATCH: تشغيل/إيقاف (المدير بس) وبيتسجل في المراجعة."""

    def get_permissions(self):
        return [IsAdminUser() if self.request.method == 'PATCH' else IsStaffUser()]

    def get(self, request):
        return Response({'addons': flags(), 'labels': {k: l for k, (_f, l) in ADDONS.items()}, 'catalog': catalog()})

    def patch(self, request):
        from .models import WorkshopSettings
        data = request.data.get('addons', request.data)
        if not isinstance(data, dict) or not data:
            return Response({'detail': tr(request, 'ابعت الإضافات اللي عايز تغيّرها',
                                          'Send the add-ons you want to change')},
                            status=http.HTTP_400_BAD_REQUEST)
        bad = [k for k in data if k not in ADDONS]
        if bad or any(not isinstance(v, bool) for v in data.values()):
            return Response({'detail': tr(
                request,
                'إضافة غير معروفة أو قيمة مش صحيحة (لازم تشغيل أو إيقاف)',
                'Unknown add-on or invalid value (must be on or off)')},
                            status=http.HTTP_400_BAD_REQUEST)
        s = WorkshopSettings.get_solo()
        for key, value in data.items():
            field, label = ADDONS[key]
            old = bool(getattr(s, field))
            if old == value:
                continue
            setattr(s, field, value)
            s.save(update_fields=[field])
            audit.log(request, AuditLog.Action.ADDON_TOGGLE, s, label, object_type='addon', object_id=s.pk,
                      before={key: old}, after={key: value})
        return Response({'addons': flags(), 'labels': {k: l for k, (_f, l) in ADDONS.items()}, 'catalog': catalog()})


def set_all(value=True):
    """مساعد للاختبارات والإعداد: تشغيل أو إيقاف كل الإضافات."""
    from .models import WorkshopSettings
    s = WorkshopSettings.get_solo()
    for f, _l in ADDONS.values():
        setattr(s, f, value)
    s.save()
