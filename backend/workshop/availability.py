from datetime import datetime, timedelta

from django.utils import timezone

ACTIVE_STATUSES = ('pending', 'confirmed')


def _bookings():
    from bookings.models import Booking
    return Booking.objects.filter(status__in=ACTIVE_STATUSES)


def slots_for(day, settings=None):
    """قائمة المواعيد المتاحة في يوم معين مع عدد المحجوز في كل ميعاد."""
    from .models import WorkshopSettings

    s = settings or WorkshopSettings.get_solo()
    step = s.slot_minutes if s.slot_minutes and s.slot_minutes > 0 else 60
    today = timezone.localdate()
    span = s.hours_for(day.weekday())
    if day < today or span is None:
        return []
    open_at, close_at = span

    day_booked = _bookings().filter(preferred_date=day).count()
    now_time = timezone.localtime().time()
    out = []
    cur = datetime.combine(day, open_at)
    end = datetime.combine(day, close_at)
    while cur < end:
        slot_time = cur.time()
        booked = _bookings().filter(preferred_date=day, preferred_time=slot_time).count()
        available = booked < s.max_per_slot and day_booked < s.daily_capacity
        if day == today and slot_time <= now_time:
            available = False
        out.append({
            'time': slot_time.strftime('%H:%M'),
            'booked': booked,
            'capacity': s.max_per_slot,
            'available': available,
        })
        cur += timedelta(minutes=step)
    return out


def check_slot(day, slot_time, lang='ar'):
    """(ok, reason) — هل ينفع نحجز في الميعاد ده؟ السبب بلغة الواجهة."""
    from .models import WorkshopSettings

    def t(ar, en):
        return en if lang == 'en' else ar

    s = WorkshopSettings.get_solo()
    today = timezone.localdate()
    if day < today:
        return False, t('لا يمكن الحجز في تاريخ سابق', 'You cannot book a date in the past')
    span = s.hours_for(day.weekday())
    if span is None:
        return False, t('الورشة مغلقة في اليوم ده، اختار يوم تاني',
                        'The workshop is closed that day. Pick another day.')
    open_at, close_at = span
    if not (open_at <= slot_time < close_at):
        return False, t(
            f'مواعيد العمل من {open_at.strftime("%H:%M")} إلى {close_at.strftime("%H:%M")}',
            f'Working hours are {open_at.strftime("%H:%M")} to {close_at.strftime("%H:%M")}')
    if day == today and slot_time <= timezone.localtime().time():
        return False, t('الميعاد ده عدّى، اختار وقت لاحق', 'That time has already passed. Pick a later time.')
    if _bookings().filter(preferred_date=day, preferred_time=slot_time).count() >= s.max_per_slot:
        return False, t('الميعاد ده مكتمل، اختار وقت تاني', 'That slot is full. Pick another time.')
    if _bookings().filter(preferred_date=day).count() >= s.daily_capacity:
        return False, t('الورشة كاملة في اليوم ده، اختار يوم تاني',
                        'The workshop is fully booked that day. Pick another day.')
    return True, ''
