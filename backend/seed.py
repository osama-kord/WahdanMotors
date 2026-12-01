"""
Run with: python manage.py shell < seed.py
Adds sample services, location, and gallery items.
"""
import os, django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from services.models import Service, GalleryItem
from locations.models import Location

# ── Services ──────────────────────────────────────────────
services_data = [
    {
        'name_ar': 'تغيير زيت المحرك',
        'name_en': 'Engine Oil Change',
        'description_ar': 'تغيير زيت المحرك وفلتر الزيت بمنتجات أصلية عالية الجودة للحفاظ على سيارتك.',
        'description_en': 'Engine oil and oil filter replacement using high-quality genuine products to keep your car running smoothly.',
        'duration_minutes': 30,
        'price': 350,
        'sort_order': 1,
    },
    {
        'name_ar': 'فحص وصيانة الفرامل',
        'name_en': 'Brake Inspection & Service',
        'description_ar': 'فحص كامل لمنظومة الفرامل وتبديل التيل والأقراص عند الحاجة لضمان سلامتك.',
        'description_en': 'Full brake system inspection with pad and disc replacement as needed for your safety.',
        'duration_minutes': 60,
        'price': 800,
        'sort_order': 2,
    },
    {
        'name_ar': 'صيانة نظام التبريد',
        'name_en': 'Cooling System Service',
        'description_ar': 'تنظيف وفحص الراديتر وتغيير سائل التبريد وفحص كل وصلات المياه.',
        'description_en': 'Radiator cleaning, coolant flush, and full hose inspection to prevent overheating.',
        'duration_minutes': 45,
        'price': 600,
        'sort_order': 3,
    },
    {
        'name_ar': 'تشخيص كمبيوتر السيارة',
        'name_en': 'Computer Diagnostics',
        'description_ar': 'فحص شامل بجهاز الكمبيوتر الحديث لاكتشاف أي أعطال مخفية في السيارة.',
        'description_en': 'Full scan with modern diagnostic equipment to detect any hidden faults in your vehicle.',
        'duration_minutes': 30,
        'price': 200,
        'sort_order': 4,
    },
    {
        'name_ar': 'تبديل وموازنة الكاوتش',
        'name_en': 'Tyre Change & Balancing',
        'description_ar': 'تركيب وموازنة الكاوتش الجديد مع ضبط زوايا السيارة للحصول على أفضل أداء.',
        'description_en': 'New tyre fitting and wheel balancing with alignment check for optimal performance.',
        'duration_minutes': 60,
        'price': 500,
        'sort_order': 5,
    },
    {
        'name_ar': 'صيانة المكيف',
        'name_en': 'Air Conditioning Service',
        'description_ar': 'فحص وتعبئة غاز المكيف وتنظيف الفلاتر لضمان برودة مثالية طوال الصيف.',
        'description_en': 'AC gas refill, filter cleaning, and full system check for perfect cooling all summer.',
        'duration_minutes': 45,
        'price': 450,
        'sort_order': 6,
    },
]

created_count = 0
for s in services_data:
    obj, created = Service.objects.get_or_create(name_ar=s['name_ar'], defaults=s)
    if created:
        created_count += 1

print(f"✅ Services: {created_count} added, {Service.objects.count()} total")

# ── Location ───────────────────────────────────────────────
loc, created = Location.objects.get_or_create(
    name_ar='ورشة وهدان موتورز',
    defaults={
        'name_en': 'Wahdan Motors Workshop',
        'address_ar': 'القاهرة، مصر',
        'address_en': 'Cairo, Egypt',
        'phone': '+201000000000',
        'latitude': 30.0444,
        'longitude': 31.2357,
        'google_maps_url': 'https://maps.google.com/?q=30.0444,31.2357',
        'is_active': True,
    }
)
print(f"✅ Location: {'added' if created else 'already exists'}")

# ── Gallery (video only — no image files needed) ───────────
videos = [
    {
        'kind': 'video',
        'title_ar': 'تغيير زيت المحرك — شرح كامل',
        'title_en': 'Engine Oil Change — Full Tutorial',
        'video_url': 'https://www.youtube.com/embed/dQw4w9WgXcQ',
        'sort_order': 1,
    },
    {
        'kind': 'video',
        'title_ar': 'كيفية فحص الفرامل بنفسك',
        'title_en': 'How to Check Your Brakes',
        'video_url': 'https://www.youtube.com/embed/dQw4w9WgXcQ',
        'sort_order': 2,
    },
]

vid_count = 0
for v in videos:
    obj, created = GalleryItem.objects.get_or_create(title_ar=v['title_ar'], defaults=v)
    if created:
        vid_count += 1

print(f"✅ Gallery videos: {vid_count} added")

# ── Admin user ─────────────────────────────────────────────
from django.contrib.auth import get_user_model
User = get_user_model()
if not User.objects.filter(username='admin').exists():
    User.objects.create_superuser('admin', 'admin@wahdanmotors.com', 'admin1234')
    print("✅ Superuser created: admin / admin1234")
else:
    print("ℹ️  Superuser 'admin' already exists")

print("\n🎉 Seed complete! Open http://localhost:5173")
