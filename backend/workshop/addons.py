"""الوضع البسيط (الإحصائيات وسجل المراجعة إضافتين شاشة بس: التسجيل نفسه شغال دايمًا حتى لو السجل مخفي).
الوضع البسيط: إضافات اختيارية بتتفتح من الإعدادات. البيانات والـ API بيفضلوا موجودين،
والإضافة المقفولة بتمنع الكتابة عليها (القراءة للمدير والموظف شغالة) وبتوقف قواعدها."""
import re

from django.http import JsonResponse
from rest_framework import status as http, views
from rest_framework.response import Response

from audit import logger as audit
from audit.models import AuditLog
from common.i18n import tr
from common.permissions import IsAdminUser, IsStaffUser

ADDONS_EN = {
    'quotations': 'Quotations',
    'inspections': 'Inspections & diagnosis',
    'technicians': 'Technicians, tasks & quality review',
    'accounting': 'Accounts, purchases & profit',
    'warranty': 'Warranty & after-sales',
    'stats': 'Statistics',
    'audit': 'Audit log',
}

ADDONS = {
    'quotations': ('addon_quotations', 'المقايسات'),
    'inspections': ('addon_inspections', 'الفحص والتشخيص'),
    'technicians': ('addon_technicians', 'الفنيين والمهام ومراجعة الجودة'),
    'accounting': ('addon_accounting', 'الحسابات والمشتريات والأرباح'),
    'warranty': ('addon_warranty', 'الضمان وما بعد البيع'),
    'stats': ('addon_stats', 'الإحصائيات'),
    'audit': ('addon_audit', 'سجل المراجعة'),
}


def enabled(key):
    from .models import WorkshopSettings
    return bool(getattr(WorkshopSettings.get_solo(), ADDONS[key][0]))


def flags():
    from .models import WorkshopSettings
    s = WorkshopSettings.get_solo()
    return {k: bool(getattr(s, f)) for k, (f, _l) in ADDONS.items()}


_P = r'^/api/admin/'
ROUTES = [
    ('quotations', re.compile(_P + r'quotations/')),
    ('inspections', re.compile(_P + r'inspection(s|-templates)/')),
    ('technicians', re.compile(_P + r'(technicians|tasks)/')),
    ('technicians', re.compile(_P + r'work-orders/\d+/(tasks|quality)/')),
    ('accounting', re.compile(_P + r'(expense-categories|expenses|suppliers|purchases|accounting)/')),
    ('warranty', re.compile(_P + r'(warranties|warranty-claims)/')),
    ('warranty', re.compile(_P + r'work-orders/\d+/(warranty|link-origin|warranty-claims)/')),
]
SAFE = ('GET', 'HEAD', 'OPTIONS')


class AddonGateMiddleware:
    """يمنع الكتابة على إضافة مقفولة برسالة عربية واضحة. الروابط العامة (لينك المقايسة والفحص) مش متأثرة."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.method not in SAFE and request.path.startswith('/api/admin/'):
            for key, rx in ROUTES:
                if rx.match(request.path):
                    if not enabled(key):
                        return JsonResponse(
                            {'detail': tr(
                                request,
                                f'إضافة «{ADDONS[key][1]}» مقفولة. شغّلها من الإعدادات الأول.',
                                f'The “{ADDONS_EN[key]}” add-on is off. Turn it on from Settings first.'),
                             'addon': key}, status=403, json_dumps_params={'ensure_ascii': False})
                    break
        return self.get_response(request)


class AddonsView(views.APIView):
    """GET: حالة الإضافات (أي موظف). PATCH: تشغيل/إيقاف (المدير بس) وبيتسجل في المراجعة."""

    def get_permissions(self):
        return [IsAdminUser() if self.request.method == 'PATCH' else IsStaffUser()]

    def get(self, request):
        return Response({'addons': flags(), 'labels': {k: l for k, (_f, l) in ADDONS.items()}})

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
        return Response({'addons': flags(), 'labels': {k: l for k, (_f, l) in ADDONS.items()}})


def set_all(value=True):
    """مساعد للاختبارات والإعداد: تشغيل أو إيقاف كل الإضافات."""
    from .models import WorkshopSettings
    s = WorkshopSettings.get_solo()
    for f, _l in ADDONS.values():
        setattr(s, f, value)
    s.save()
