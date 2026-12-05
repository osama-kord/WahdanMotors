"""Sample ad-campaign data for the demo preview. Run: python manage.py shell < campaigns_demo.py

Safe to run twice. It does not create any invoice or payment: the money in the campaigns view
comes only from invoices that already exist (INV-0001 and INV-0002 belong to bookings 1 and 2).
Everything here is invented sample data for the preview build.
"""
from datetime import timedelta

from django.utils import timezone

from bookings.models import Booking
from bookings.views import link_customer_and_vehicle
from customers.models import Customer
from services.models import Service
from workshop.models import Invoice, WorkOrder, WorkOrderItem

now = timezone.now()

# 1) حجزين قدام فيهم فواتير حقيقية: نربطهم بحملاتهم (أمر الشغل والفاتورة ياخدوا المصدر بنفس الطريقة)
for pk, campaign in ((1, 'winter_checkup'), (2, 'free_inspection')):
    booking = Booking.objects.filter(pk=pk).first()
    if booking and not (booking.source or booking.utm_campaign):
        booking.source, booking.utm_medium, booking.utm_campaign = 'facebook', 'cpc', campaign
        booking.save(update_fields=['source', 'utm_medium', 'utm_campaign'])
        for wo in WorkOrder.objects.filter(booking=booking):
            wo.source, wo.utm_medium, wo.utm_campaign = booking.source, booking.utm_medium, booking.utm_campaign
            wo.save(update_fields=['source', 'utm_medium', 'utm_campaign'])
            for inv in Invoice.objects.filter(work_order=wo):
                inv.source, inv.utm_medium, inv.utm_campaign = wo.source, wo.utm_medium, wo.utm_campaign
                inv.save(update_fields=['source', 'utm_medium', 'utm_campaign'])

# 2) حجوزات جديدة على ٢٧ يوم: (أيام فاتت، الاسم، الخدمة، الحالة، المصدر، الوسيط، الحملة، أمر شغل؟، العربية)
ROWS = [
    (24, 'خالد عبد الغفار', 6, 'converted', 'facebook', 'cpc', 'winter_checkup', 'in_progress', ('هيونداي', 'النترا')),
    (15, 'رانيا السيد', 1, 'pending', 'fb', 'cpc', 'winter-checkup', None, ('كيا', 'سبورتاج')),
    (9, 'مصطفى البحيري', 4, 'cancelled', 'facebook', 'cpc', 'winter_checkup', None, ('شيفروليه', 'أوبترا')),
    (12, 'إيمان صلاح', 4, 'converted', 'facebook', 'cpc', 'free_inspection', 'open', ('نيسان', 'صني')),
    (6, 'حسام الدمرداش', 2, 'confirmed', 'facebook', 'cpc', 'free_inspection', None, ('تويوتا', 'كورولا')),
    (20, 'أحمد النجار', 2, 'converted', 'instagram', 'social', 'brake_reels', 'in_progress', ('سكودا', 'أوكتافيا')),
    (11, 'هبة الشرقاوي', 2, 'pending', 'instagram', 'social', 'brake_reels', None, ('رينو', 'لوجان')),
    (7, 'ياسر عبد الحميد', 3, 'cancelled', 'instagram', 'social', 'brake_reels', None, ('فيات', 'تيبو')),
    (2, 'نادية فوزي', 2, 'pending', 'instagram', 'social', 'brake_reels', None, ('كيا', 'سيراتو')),
    (18, 'عماد قنديل', 1, 'confirmed', 'google', 'organic', '', None, ('هيونداي', 'إلنترا')),
    (4, 'سلمى عاطف', 5, 'pending', 'google', 'organic', '', None, ('ميتسوبيشي', 'لانسر')),
    (22, 'وليد منصور', 7, 'completed', '', '', '', None, ('بيجو', '301')),
    (10, 'دينا الحداد', 3, 'confirmed', 'direct', '', '', None, ('MG', '5')),
]
if not Booking.objects.filter(phone__startswith='+2010012346').exists():
    for n, (ago, name, svc_id, status, source, medium, campaign, wo_status, car) in enumerate(ROWS, start=1):
        service = Service.objects.filter(pk=svc_id).first()
        if service is None:
            continue
        created = now - timedelta(days=ago, hours=n % 5)
        when = (created + timedelta(days=2)).date()
        booking = Booking.objects.create(
            service=service, customer_name=name, phone=f'+2010012346{n:02d}', preferred_date=when,
            preferred_time='10:30' if n % 2 else '13:00', status='pending',
            source=source, utm_medium=medium, utm_campaign=campaign)
        Booking.objects.filter(pk=booking.pk).update(created_at=created)
        link_customer_and_vehicle(booking, car[0], car[1], '')
        booking.refresh_from_db()
        if wo_status:
            order = WorkOrder.objects.create(customer=booking.customer, vehicle=booking.vehicle, booking=booking,
                                             complaint=service.name_ar, status=wo_status)
            WorkOrder.objects.filter(pk=order.pk).update(opened_at=created + timedelta(days=2))
            WorkOrderItem.objects.create(work_order=order, service=service, description=service.name_ar,
                                         quantity=1, unit_price=service.price)
        Booking.objects.filter(pk=booking.pk).update(status=status)

print('bookings', Booking.objects.count(), 'work orders', WorkOrder.objects.count(), 'invoices', Invoice.objects.count())
