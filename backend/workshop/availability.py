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


def check_slot(day, slot_time):
    """(ok, reason) — هل ينفع نحجز في الميعاد ده؟"""
    from .models import WorkshopSettings

    s = WorkshopSettings.get_solo()
    today = timezone.localdate()
    if day < today:
        return False, 'لا يمكن الحجز في تاريخ سابق'
    span = s.hours_for(day.weekday())
    if span is None:
        return False, 'الورشة مغلقة في اليوم ده، اختار يوم تاني'
    open_at, close_at = span
    if not (open_at <= slot_time < close_at):
        return False, f'مواعيد العمل من {open_at.strftime("%H:%M")} إلى {close_at.strftime("%H:%M")}'
    if day == today and slot_time <= timezone.localtime().time():
        return False, 'الميعاد ده عدّى، اختار وقت لاحق'
    if _bookings().filter(preferred_date=day, preferred_time=slot_time).count() >= s.max_per_slot:
        return False, 'الميعاد ده مكتمل، اختار وقت تاني'
    if _bookings().filter(preferred_date=day).count() >= s.daily_capacity:
        return False, 'الورشة كاملة في اليوم ده، اختار يوم تاني'
    return True, ''
