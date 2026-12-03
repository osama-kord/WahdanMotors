"""
Demo data for the Wahdan Motors preview build.

Run with:  DEMO_ADMIN_PASSWORD=... python manage.py shell < demo_seed.py

Everything here is invented sample data. Nothing in this file comes from the
real workshop: names, phones and plate numbers are fake.
"""
import os
from datetime import date, timedelta

from django.contrib.auth import get_user_model

from bookings.models import Booking
from customers.models import Customer
from workshop.models import Vehicle
from favorites.models import Favorite
from locations.models import Location
from services.models import GalleryItem, Service

Booking.objects.all().delete()
Vehicle.objects.all().delete()
Customer.objects.all().delete()
Favorite.objects.all().delete()
GalleryItem.objects.all().delete()
Location.objects.all().delete()
Service.objects.all().delete()

SERVICES = [
    ('تغيير زيت وفلتر', 'Oil & Filter Change', 30, 850, 1),
    ('فحص وصيانة فرامل', 'Brake Inspection & Service', 60, 1200, 2),
    ('ضبط زوايا وترصيص', 'Wheel Alignment & Balancing', 45, 400, 3),
    ('فحص كمبيوتر (أعطال)', 'Computer Diagnostics', 30, 250, 4),
    ('صيانة تكييف وتعبئة فريون', 'AC Service & Refrigerant', 60, 900, 5),
    ('صيانة دورية شاملة', 'Full Periodic Service', 120, 2400, 6),
    ('تغيير طقم كاتينة', 'Timing Belt Replacement', 180, 3500, 7),
    ('إصلاح عفشة ومساعدين', 'Suspension & Shock Repair', 150, 2800, 8),
]
services = {}
for ar, en, dur, price, order in SERVICES:
    services[ar] = Service.objects.create(
        name_ar=ar, name_en=en,
        description_ar='خدمة تجريبية للعرض فقط.',
        description_en='Sample service shown for the demo only.',
        duration_minutes=dur, price=price, sort_order=order,
    )

Location.objects.create(
    name_ar='ورشة وهدان موتورز (نسخة تجريبية)',
    name_en='Wahdan Motors Workshop (demo)',
    address_ar='أول شارع نجف الجامعة، طنطا، الغربية',
    address_en='Start of Nagaf El Gamaa St, Tanta, Gharbia',
    phone='+201000000000',
    latitude=30.788500, longitude=31.001900,
    google_maps_url='https://maps.google.com/?q=30.7885,31.0019',
    sort_order=1,
)

CUSTOMERS = [
    ('محمود عبد الرحمن', '01001234501', 'تويوتا', 'كورولا 2019', 'ط ن ب 4821', -21),
    ('سارة مصطفى', '01001234502', 'هيونداي', 'إلنترا 2021', 'ط ن ج 1934', -6),
    ('أحمد الشريف', '01001234503', 'نيسان', 'صني 2017', 'ط ن أ 7742', 9),
    ('هالة فؤاد', '01001234504', 'كيا', 'سيراتو 2020', 'ط ن د 3310', 14),
    ('محمد الجندي', '01001234505', 'شيفروليه', 'أوبترا 2016', 'ط ن ه 6608', 22),
    ('ياسمين حمدي', '01001234506', 'فيات', 'تيبو 2018', 'ط ن و 2207', 27),
    ('كريم عبد الله', '01001234507', 'سكودا', 'أوكتافيا 2015', 'ط ن ز 9915', 41),
    ('نورهان سامي', '01001234508', 'ميتسوبيشي', 'لانسر 2014', 'ط ن ح 5083', 55),
    ('عمرو حسن', '01001234509', 'رينو', 'لوجان 2019', 'ط ن ط 4471', 63),
    ('دعاء إبراهيم', '01001234510', 'سوزوكي', 'سويفت 2022', 'ط ن ي 8126', 78),
    ('طارق زكي', '01001234511', 'بيجو', '301 2018', 'ط ن ك 1590', 95),
    ('منى رشاد', '01001234512', 'تويوتا', 'ياريس 2020', 'ط ن ل 6734', 120),
    ('إسلام فتحي', '01001234513', 'هيونداي', 'أكسنت 2016', 'ط ن م 2846', 145),
    ('شيماء عادل', '01001234514', 'أوبل', 'كورسا 2013', 'ط ن ن 7052', 170),
]
today = date.today()
customers = []
for name, phone, car_type, car_model, plate, offset in CUSTOMERS:
    customer = Customer.objects.create(
        name=name, phone=phone,
        notes='بيانات تجريبية' if offset < 0 else '',
    )
    Vehicle.objects.create(
        customer=customer, make=car_type, model=car_model, plate_number=plate,
        next_maintenance_date=today + timedelta(days=offset),
    )
    customers.append(customer)

BOOKINGS = [
    ('محمود عبد الرحمن', '01001234501', 'تويوتا', 'كورولا 2019', 'ط ن ب 4821', 'تغيير زيت وفلتر', -3, '10:30', 'completed'),
    ('سارة مصطفى', '01001234502', 'هيونداي', 'إلنترا 2021', 'ط ن ج 1934', 'فحص وصيانة فرامل', -2, '12:00', 'completed'),
    ('أحمد الشريف', '01001234503', 'نيسان', 'صني 2017', 'ط ن أ 7742', 'فحص كمبيوتر (أعطال)', -1, '09:00', 'completed'),
    ('محمد الجندي', '01001234505', 'شيفروليه', 'أوبترا 2016', 'ط ن ه 6608', 'صيانة تكييف وتعبئة فريون', 0, '11:00', 'confirmed'),
    ('هالة فؤاد', '01001234504', 'كيا', 'سيراتو 2020', 'ط ن د 3310', 'ضبط زوايا وترصيص', 0, '13:30', 'confirmed'),
    ('ياسمين حمدي', '01001234506', 'فيات', 'تيبو 2018', 'ط ن و 2207', 'صيانة دورية شاملة', 1, '09:30', 'confirmed'),
    ('كريم عبد الله', '01001234507', 'سكودا', 'أوكتافيا 2015', 'ط ن ز 9915', 'تغيير طقم كاتينة', 1, '11:00', 'pending'),
    ('نورهان سامي', '01001234508', 'ميتسوبيشي', 'لانسر 2014', 'ط ن ح 5083', 'إصلاح عفشة ومساعدين', 2, '10:00', 'pending'),
    ('عمرو حسن', '01001234509', 'رينو', 'لوجان 2019', 'ط ن ط 4471', 'تغيير زيت وفلتر', 2, '15:00', 'pending'),
    ('دعاء إبراهيم', '01001234510', 'سوزوكي', 'سويفت 2022', 'ط ن ي 8126', 'فحص وصيانة فرامل', 3, '12:30', 'pending'),
    ('طارق زكي', '01001234511', 'بيجو', '301 2018', 'ط ن ك 1590', 'صيانة تكييف وتعبئة فريون', 4, '09:00', 'pending'),
    ('منى رشاد', '01001234512', 'تويوتا', 'ياريس 2020', 'ط ن ل 6734', 'ضبط زوايا وترصيص', 5, '14:00', 'cancelled'),
    ('إسلام فتحي', '01001234513', 'هيونداي', 'أكسنت 2016', 'ط ن م 2846', 'فحص كمبيوتر (أعطال)', 6, '10:30', 'pending'),
]
for name, phone, car_type, car_model, plate, service, offset, time, status in BOOKINGS:
    booking = Booking.objects.create(
        service=services[service], customer_name=name, phone=phone,
        preferred_date=today + timedelta(days=offset),
        preferred_time=time, status=status,
        notes='حجز تجريبي للعرض' if status == 'pending' else '',
    )
    # نفس منطق الفورم العام: الحجز بيتربط بعميل وعربية حقيقيين
    customer = Customer.objects.filter(phone=phone).first()
    vehicle = Vehicle.objects.filter(customer=customer, plate_number=plate).first() if customer else None
    booking.customer = customer
    booking.vehicle = vehicle
    booking.save(update_fields=['customer', 'vehicle'])

User = get_user_model()
password = os.environ.get('DEMO_ADMIN_PASSWORD')
username = os.environ.get('DEMO_ADMIN_USERNAME', 'wahdan-demo')
if password:
    # The demo login is fixed for the client preview: update it in place, never delete it.
    user, created = User.objects.get_or_create(
        username=username,
        defaults={'email': 'demo@example.com', 'is_staff': True, 'is_superuser': True},
    )
    user.email = 'demo@example.com'
    user.is_staff = True
    user.is_superuser = True
    user.set_password(password)
    user.save()
    print(f'demo superuser {"created" if created else "updated"}: {username}')
else:
    print('DEMO_ADMIN_PASSWORD not set - existing demo login left untouched')

print(f'services={Service.objects.count()} customers={Customer.objects.count()} bookings={Booking.objects.count()}')
