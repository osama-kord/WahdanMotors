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
    if day < today or str(day.weekday()) not in s.day_list:
        return []

    day_booked = _bookings().filter(preferred_date=day).count()
    now_time = timezone.localtime().time()
    out = []
    cur = datetime.combine(day, s.open_time)
    end = datetime.combine(day, s.close_time)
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
    if str(day.weekday()) not in s.day_list:
        return False, 'الورشة مغلقة في اليوم ده، اختار يوم تاني'
    if not (s.open_time <= slot_time < s.close_time):
        return False, f'مواعيد العمل من {s.open_time.strftime("%H:%M")} إلى {s.close_time.strftime("%H:%M")}'
    if day == today and slot_time <= timezone.localtime().time():
        return False, 'الميعاد ده عدّى، اختار وقت لاحق'
    if _bookings().filter(preferred_date=day, preferred_time=slot_time).count() >= s.max_per_slot:
        return False, 'الميعاد ده مكتمل، اختار وقت تاني'
    if _bookings().filter(preferred_date=day).count() >= s.daily_capacity:
        return False, 'الورشة كاملة في اليوم ده، اختار يوم تاني'
    return True, ''
