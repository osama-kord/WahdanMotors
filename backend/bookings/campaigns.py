"""تقرير الحملات: كل حملة جابت كام حجز، كام منهم بقى أمر شغل، وكام جنيه اتفوتر منها."""
import re
from collections import Counter
from datetime import date
from decimal import Decimal

from django.db.models import Prefetch
from rest_framework.response import Response
from rest_framework.views import APIView

from common.i18n import tr
from common.permissions import IsAdminUser
from workshop.models import Invoice, WorkOrder

from .models import Booking

_SPACES = re.compile(r'\s+')
_SEPARATORS = re.compile(r'[\s_\-+.]+')

# أسماء مختلفة لنفس المصدر بتتجمع في سطر واحد
SOURCE_ALIASES = {
    'fb': 'facebook', 'face': 'facebook', 'facebook.com': 'facebook', 'm.facebook.com': 'facebook',
    'l.facebook.com': 'facebook', 'meta': 'facebook',
    'ig': 'instagram', 'insta': 'instagram', 'instagram.com': 'instagram', 'l.instagram.com': 'instagram',
    'wa': 'whatsapp', 'whats': 'whatsapp', 'wa.me': 'whatsapp',
    'google.com': 'google', 'adwords': 'google', 'google ads': 'google', 'googleads': 'google',
    'tt': 'tiktok', 'tik tok': 'tiktok', 'tiktok.com': 'tiktok',
}
NO_SOURCE = {'', 'direct', '(direct)', 'none', '(none)', 'null', 'undefined', 'unknown'}


def clean_text(value, limit):
    """حروف صغيرة، مسافات مفردة، وحد أقصى للطول."""
    return _SPACES.sub(' ', str(value or '')).strip().lower()[:limit]


def source_key(raw):
    s = clean_text(raw, 60)
    if s in NO_SOURCE:
        return ''
    return SOURCE_ALIASES.get(s, s)


def campaign_key(raw):
    """summer_sale و Summer-Sale و summer sale بيتحسبوا حملة واحدة."""
    return _SEPARATORS.sub(' ', clean_text(raw, 80)).strip()


def _zero():
    return {'bookings': 0, 'cancelled': 0, 'work_orders': 0, 'invoiced': Decimal('0'),
            'collected': Decimal('0'), 'waiting': 0, 'waiting_value': Decimal('0')}


def _add(bucket, entry):
    for k in ('bookings', 'cancelled', 'work_orders', 'waiting'):
        bucket[k] += entry[k]
    for k in ('invoiced', 'collected', 'waiting_value'):
        bucket[k] += entry[k]


def _money(bucket):
    out = dict(bucket)
    for k in ('invoiced', 'collected', 'waiting_value'):
        out[k] = f'{out[k]:.2f}'
    return out


def _entry(booking):
    wo = getattr(booking, 'work_order', None)
    cancelled = booking.status == Booking.Status.CANCELLED
    e = _zero()
    e['bookings'] = 1
    e['cancelled'] = 1 if cancelled else 0
    if wo is not None:
        e['work_orders'] = 1
    issued = [i for i in (wo.invoices.all() if wo else []) if i.status in (Invoice.Status.SENT, Invoice.Status.PAID)]
    if issued:
        e['invoiced'] = sum((i.total for i in issued), Decimal('0'))
        e['collected'] = sum((i.amount_paid or Decimal('0') for i in issued), Decimal('0'))
    elif not cancelled:
        # لسه ما اتفوترش: فاتورة مسودة أو مفيش فاتورة خالص
        e['waiting'] = 1
        if wo is not None and wo.status != WorkOrder.Status.CANCELLED:
            e['waiting_value'] = wo.total
    return e


def parse_day(value):
    if not value:
        return None
    return date.fromisoformat(value)


def build_report(start=None, end=None):
    qs = Booking.objects.select_related('work_order', 'service').prefetch_related(
        Prefetch('work_order__invoices', queryset=Invoice.objects.prefetch_related('lines')))
    if start:
        qs = qs.filter(created_at__date__gte=start)
    if end:
        qs = qs.filter(created_at__date__lte=end)

    groups, labels = {}, {}
    none_bucket, total = _zero(), _zero()
    for booking in qs:
        entry = _entry(booking)
        _add(total, entry)
        sk, ck = source_key(booking.source), campaign_key(booking.utm_campaign)
        if not sk and not ck:
            _add(none_bucket, entry)
            continue
        key = (sk, ck)
        _add(groups.setdefault(key, _zero()), entry)
        # الاسم المعروض: أكتر شكل اتكتب بيه الاسم من اللينكات
        labels.setdefault(key, Counter())[clean_text(booking.utm_campaign, 80)] += 1

    rows = []
    for (sk, ck), bucket in groups.items():
        shown = labels[(sk, ck)].most_common(1)[0][0] if ck else ''
        rows.append({'source': sk, 'campaign': shown, **bucket})
    rows.sort(key=lambda r: (-r['invoiced'], -r['work_orders'], -r['bookings'], r['source'], r['campaign']))

    best = None
    if rows:
        top = rows[0]
        basis = 'money' if top['invoiced'] > 0 else ('orders' if top['work_orders'] > 0 else 'bookings')
        best = {'source': top['source'], 'campaign': top['campaign'], 'bookings': top['bookings'],
                'work_orders': top['work_orders'], 'invoiced': f"{top['invoiced']:.2f}", 'basis': basis}

    # أوامر شغل من غير حجز (زبون جه بنفسه): مش بتدخل في الحملات، بس بنعرضها عشان الأرقام تتفهم
    walk = WorkOrder.objects.filter(booking__isnull=True)
    if start:
        walk = walk.filter(opened_at__date__gte=start)
    if end:
        walk = walk.filter(opened_at__date__lte=end)
    walk = walk.prefetch_related(Prefetch('invoices', queryset=Invoice.objects.prefetch_related('lines')))
    walk_in = {'work_orders': 0, 'invoiced': Decimal('0')}
    for wo in walk:
        walk_in['work_orders'] += 1
        walk_in['invoiced'] += sum((i.total for i in wo.invoices.all()
                                    if i.status in (Invoice.Status.SENT, Invoice.Status.PAID)), Decimal('0'))
    walk_in['invoiced'] = f"{walk_in['invoiced']:.2f}"

    return {
        'from': start.isoformat() if start else None, 'to': end.isoformat() if end else None,
        'rows': [_money(r) for r in rows], 'no_campaign': _money(none_bucket), 'total': _money(total),
        'best': best, 'walk_in': walk_in,
    }


class AdminCampaignsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request):
        try:
            start, end = parse_day(request.query_params.get('from')), parse_day(request.query_params.get('to'))
        except ValueError:
            return Response({'detail': tr(request, 'التاريخ لازم يكون بصيغة سنة-شهر-يوم',
                                          'Dates must look like YYYY-MM-DD')}, status=400)
        if start and end and start > end:
            return Response({'detail': tr(request, 'بداية الفترة لازم تكون قبل نهايتها',
                                          'The start of the range must be before its end')}, status=400)
        return Response(build_report(start, end))
