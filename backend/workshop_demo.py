"""
Demo data for the workshop modules (work orders, invoices, parts stock).

Run AFTER demo_seed.py:
    python manage.py shell < workshop_demo.py

Everything here is invented sample data for the preview build.
"""
from datetime import date, timedelta
from decimal import Decimal

from bookings.models import Booking
from customers.models import Customer
from services.models import Service
from workshop.models import (Invoice, InvoiceLine, InvoicePayment, Part, PartUsage, StockMovement,
                             Vehicle, WorkOrder, WorkOrderItem, WorkshopSettings)

InvoiceLine.objects.all().delete()
Invoice.objects.all().delete()
StockMovement.objects.all().delete()
PartUsage.objects.all().delete()
WorkOrderItem.objects.all().delete()
WorkOrder.objects.all().delete()
Vehicle.objects.all().delete()
Part.objects.all().delete()

DEMO = 'بيانات تجريبية للعرض'

s = WorkshopSettings.get_solo()
s.daily_capacity = 8
s.max_per_slot = 2
s.slot_minutes = 60
s.open_time = '09:00'
s.close_time = '18:00'
s.working_days = '0,1,2,3,4,6'
s.save()

PARTS = [
    ('OIL-5W30', 'زيت محرك 5W-30 (4 لتر)', 'Engine oil 5W-30 4L', 'جالون', 620, 850, 24, 6, 'رف A1'),
    ('FLT-OIL-01', 'فلتر زيت', 'Oil filter', 'قطعة', 85, 150, 32, 10, 'رف A2'),
    ('FLT-AIR-01', 'فلتر هواء', 'Air filter', 'قطعة', 110, 200, 18, 6, 'رف A2'),
    ('FLT-AC-01', 'فلتر تكييف', 'Cabin filter', 'قطعة', 95, 180, 12, 6, 'رف A3'),
    ('BRK-PAD-F', 'طقم تيل فرامل أمامي', 'Front brake pads', 'طقم', 480, 750, 9, 4, 'رف B1'),
    ('BRK-DISC-F', 'قرص فرامل أمامي', 'Front brake disc', 'قطعة', 700, 1100, 4, 4, 'رف B2'),
    ('SPK-PLG-4', 'طقم بوجيهات (4)', 'Spark plugs set of 4', 'طقم', 240, 420, 15, 5, 'رف C1'),
    ('BELT-TIM-01', 'سير كاتينة', 'Timing belt', 'قطعة', 560, 900, 6, 3, 'رف C2'),
    ('BAT-70A', 'بطارية 70 أمبير', 'Battery 70Ah', 'قطعة', 1500, 2100, 3, 2, 'رف D1'),
    ('WPR-24', 'مساحة زجاج 24 بوصة', 'Wiper blade 24"', 'قطعة', 70, 140, 20, 8, 'رف D2'),
    ('COOL-GRN', 'ماء رادياتير أخضر (4 لتر)', 'Coolant 4L', 'جالون', 130, 220, 11, 5, 'رف A4'),
    ('BULB-H4', 'لمبة H4', 'H4 bulb', 'قطعة', 45, 100, 26, 10, 'رف E1'),
]
parts = {}
for code, ar, en, unit, cost, sale, qty, reorder, loc in PARTS:
    parts[code] = Part.objects.create(
        code=code, name_ar=ar, name_en=en, unit=unit,
        cost_price=Decimal(cost), sale_price=Decimal(sale),
        stock_qty=qty, reorder_level=reorder, location=loc,
    )

customers = list(Customer.objects.all())
vehicles = {}
for c in customers:
    existing = list(c.vehicles.all())
    if existing:
        vehicles[c.id] = existing
        continue
    vehicles[c.id] = [Vehicle.objects.create(
        customer=c, make='—', model='—', mileage=None, notes=DEMO,
    )]

# عميلين عندهم أكتر من عربية
multi = [
    (0, 'شيفروليه', 'أوبترا 2015', 'ط ن د 5510', 186000),
    (1, 'كيا', 'سيراتو 2022', 'ط ن ه 3390', 41000),
    (2, 'فيات', 'تيبو 2018', 'ط ن و 8820', 132000),
]
for idx, make, model, plate, km in multi:
    if idx < len(customers):
        c = customers[idx]
        v = Vehicle.objects.create(customer=c, make=make, model=model, plate_number=plate,
                                   mileage=km, notes=DEMO + ' — العربية التانية للعميل')
        vehicles[c.id].append(v)

import re

for cid, vs in vehicles.items():
    for i, v in enumerate(vs):
        v.mileage = v.mileage or (60000 + (cid * 7300) + (i * 21000))
        found = re.search(r'(19|20)\d{2}', v.model or '')
        v.year = int(found.group(0)) if found else None
        v.save()

oil = Service.objects.filter(name_ar='تغيير زيت وفلتر').first()
brakes = Service.objects.filter(name_ar='فحص وصيانة فرامل').first()
diag = Service.objects.filter(name_ar='فحص كمبيوتر (أعطال)').first()
periodic = Service.objects.filter(name_ar='صيانة دورية شاملة').first()
ac = Service.objects.filter(name_ar='صيانة تكييف وتعبئة فريون').first()

WORK_ORDERS = [
    # (customer_index, vehicle_index, status, technician, complaint, items, parts)
    (0, 0, 'delivered', 'م. سامح', 'صوت في الفرامل الأمامية',
     [(brakes, 'فحص وتغيير تيل فرامل أمامي', 1, 300)],
     [('BRK-PAD-F', 1)]),
    (1, 0, 'in_progress', 'م. كريم', 'صيانة دورية 20 ألف كم',
     [(periodic, 'صيانة دورية شاملة', 1, 600), (oil, 'تغيير زيت وفلتر', 1, 120)],
     [('OIL-5W30', 1), ('FLT-OIL-01', 1), ('FLT-AIR-01', 1)]),
    (2, 0, 'waiting_parts', 'م. سامح', 'التكييف مش مبرد',
     [(ac, 'فحص دورة التكييف', 1, 250)],
     [('FLT-AC-01', 1)]),
    (3, 1 if len(vehicles.get(customers[3].id, [])) > 1 else 0, 'open', 'م. أحمد', 'لمبة التشيك نورت',
     [(diag, 'فحص كمبيوتر وتقرير أعطال', 1, 200)],
     []),
    (4, 0, 'done', 'م. كريم', 'تغيير سير كاتينة',
     [(Service.objects.filter(name_ar='تغيير طقم كاتينة').first(), 'تغيير طقم كاتينة', 1, 700)],
     [('BELT-TIM-01', 1)]),
    (5, 0, 'open', 'م. أحمد', 'مساحة الزجاج بايظة',
     [(oil, 'تغيير مساحة زجاج', 1, 50)],
     [('WPR-24', 2)]),
]

orders = []
for ci, vi, st, tech, complaint, items, used in WORK_ORDERS:
    if ci >= len(customers):
        continue
    c = customers[ci]
    vs = vehicles.get(c.id) or []
    if not vs:
        continue
    v = vs[min(vi, len(vs) - 1)]
    wo = WorkOrder.objects.create(
        customer=c, vehicle=v, status=st, technician=tech, complaint=complaint,
        mileage_in=v.mileage, notes=DEMO,
    )
    for svc, desc, qty, price in items:
        WorkOrderItem.objects.create(work_order=wo, service=svc, description=desc,
                                     quantity=qty, unit_price=Decimal(price))
    for code, qty in used:
        PartUsage.objects.create(work_order=wo, part=parts[code], quantity=qty,
                                 unit_price=parts[code].sale_price)
    orders.append(wo)

# ربط حجزين موجودين بأوامر شغل عشان يبان الربط بين الحجز والعميل والعربية
bookings = list(Booking.objects.order_by('id')[:2])
for b, wo in zip(bookings, orders[:2]):
    if not b.customer_id:
        cust = Customer.objects.filter(phone=b.phone).first()
        if cust:
            b.customer = cust
            b.vehicle = (vehicles.get(cust.id) or [None])[0]
            b.save(update_fields=['customer', 'vehicle'])
    if b.customer_id and not WorkOrder.objects.filter(booking=b).exists():
        wo.booking = b
        wo.save(update_fields=['booking'])

# ترقيم مرتب من 1 عشان العرض يبان طبيعي
for i, wo in enumerate(WorkOrder.objects.order_by('opened_at', 'id'), 1):
    wo.number = f'WO-{i:04d}'
    wo.save(update_fields=['number'])

# فواتير: واحدة مدفوعة، واحدة مرسلة، واحدة مسودة
paid_wo, sent_wo, draft_wo = orders[0], orders[1], orders[4]
inv1 = Invoice.objects.create(work_order=paid_wo, customer=paid_wo.customer, vehicle=paid_wo.vehicle,
                              status='paid', issued_at=date.today() - timedelta(days=9),
                              tax_rate=Decimal('14'), notes=DEMO)
for it in paid_wo.items.all():
    InvoiceLine.objects.create(invoice=inv1, description=it.description, quantity=it.quantity, unit_price=it.unit_price)
for u in paid_wo.part_usages.all():
    InvoiceLine.objects.create(invoice=inv1, description=f'{u.part.name_ar} ({u.part.code})',
                               quantity=u.quantity, unit_price=u.unit_price)
InvoicePayment.objects.create(invoice=inv1, amount=inv1.total, note='دفعة على الفاتورة')
inv1.recalc_amount_paid()

inv2 = Invoice.objects.create(work_order=sent_wo, customer=sent_wo.customer, vehicle=sent_wo.vehicle,
                              status='sent', issued_at=date.today() - timedelta(days=2),
                              due_at=date.today() + timedelta(days=5),
                              tax_rate=Decimal('14'), notes=DEMO)
for it in sent_wo.items.all():
    InvoiceLine.objects.create(invoice=inv2, description=it.description, quantity=it.quantity, unit_price=it.unit_price)
for u in sent_wo.part_usages.all():
    InvoiceLine.objects.create(invoice=inv2, description=f'{u.part.name_ar} ({u.part.code})',
                               quantity=u.quantity, unit_price=u.unit_price)

inv3 = Invoice.objects.create(work_order=draft_wo, customer=draft_wo.customer, vehicle=draft_wo.vehicle,
                              status='draft', tax_rate=Decimal('14'), notes=DEMO)
for it in draft_wo.items.all():
    InvoiceLine.objects.create(invoice=inv3, description=it.description, quantity=it.quantity, unit_price=it.unit_price)

for i, inv in enumerate(Invoice.objects.order_by('created_at', 'id'), 1):
    inv.number = f'INV-{i:04d}'
    inv.save(update_fields=['number'])

print(f'parts={Part.objects.count()} vehicles={Vehicle.objects.count()} '
      f'work_orders={WorkOrder.objects.count()} invoices={Invoice.objects.count()}')
