<?php

namespace Database\Seeders;

use App\Models\GalleryItem;
use App\Models\Location;
use App\Models\Service;
use App\Models\SiteContent;
use App\Models\User;
use App\Models\WorkshopSettings;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $services = [
            ['name_ar' => 'تغيير زيت المحرك', 'name_en' => 'Engine Oil Change', 'description_ar' => 'تغيير زيت المحرك وفلتر الزيت بمنتجات أصلية عالية الجودة للحفاظ على سيارتك.', 'description_en' => 'Engine oil and oil filter replacement using high-quality genuine products to keep your car running smoothly.', 'duration_minutes' => 30, 'price' => 350, 'sort_order' => 1],
            ['name_ar' => 'فحص وصيانة الفرامل', 'name_en' => 'Brake Inspection & Service', 'description_ar' => 'فحص كامل لمنظومة الفرامل وتبديل التيل والأقراص عند الحاجة لضمان سلامتك.', 'description_en' => 'Full brake system inspection with pad and disc replacement as needed for your safety.', 'duration_minutes' => 60, 'price' => 800, 'sort_order' => 2],
            ['name_ar' => 'صيانة نظام التبريد', 'name_en' => 'Cooling System Service', 'description_ar' => 'تنظيف وفحص الراديتر وتغيير سائل التبريد وفحص كل وصلات المياه.', 'description_en' => 'Radiator cleaning, coolant flush, and full hose inspection to prevent overheating.', 'duration_minutes' => 45, 'price' => 600, 'sort_order' => 3],
            ['name_ar' => 'تشخيص كمبيوتر السيارة', 'name_en' => 'Computer Diagnostics', 'description_ar' => 'فحص شامل بجهاز الكمبيوتر الحديث لاكتشاف أي أعطال مخفية في السيارة.', 'description_en' => 'Full scan with modern diagnostic equipment to detect any hidden faults in your vehicle.', 'duration_minutes' => 30, 'price' => 200, 'sort_order' => 4],
            ['name_ar' => 'تبديل وموازنة الكاوتش', 'name_en' => 'Tyre Change & Balancing', 'description_ar' => 'تركيب وموازنة الكاوتش الجديد مع ضبط زوايا السيارة للحصول على أفضل أداء.', 'description_en' => 'New tyre fitting and wheel balancing with alignment check for optimal performance.', 'duration_minutes' => 60, 'price' => 500, 'sort_order' => 5],
            ['name_ar' => 'صيانة المكيف', 'name_en' => 'Air Conditioning Service', 'description_ar' => 'فحص وتعبئة غاز المكيف وتنظيف الفلاتر لضمان برودة مثالية طوال الصيف.', 'description_en' => 'AC gas refill, filter cleaning, and full system check for perfect cooling all summer.', 'duration_minutes' => 45, 'price' => 450, 'sort_order' => 6],
        ];

        foreach ($services as $service) {
            Service::updateOrCreate(['name_ar' => $service['name_ar']], $service);
        }

        Location::updateOrCreate(
            ['name_ar' => 'ورشة وهدان موتورز'],
            [
                'name_en' => 'Wahdan Motors Workshop',
                'address_ar' => 'القاهرة، مصر',
                'address_en' => 'Cairo, Egypt',
                'phone' => '+201000000000',
                'latitude' => 30.0444,
                'longitude' => 31.2357,
                'google_maps_url' => 'https://maps.google.com/?q=30.0444,31.2357',
                'is_active' => true,
            ]
        );

        $videos = [
            ['kind' => 'video', 'title_ar' => 'تغيير زيت المحرك — شرح كامل', 'title_en' => 'Engine Oil Change — Full Tutorial', 'video_url' => 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'sort_order' => 1],
            ['kind' => 'video', 'title_ar' => 'كيفية فحص الفرامل بنفسك', 'title_en' => 'How to Check Your Brakes', 'video_url' => 'https://www.youtube.com/embed/dQw4w9WgXcQ', 'sort_order' => 2],
        ];

        foreach ($videos as $video) {
            GalleryItem::updateOrCreate(['title_ar' => $video['title_ar']], $video);
        }

        // Fixed admin account. firstOrCreate: the username is always "admin",
        // but the password/email are only set on first creation so re-seeding
        // never overwrites a password the admin later changed or reset.
        User::firstOrCreate(
            ['username' => 'admin'],
            [
                'name' => 'admin',
                'email' => 'osamagamalmohammed@gmail.com',
                'phone' => null,
                'role' => 'admin',
                'password' => 'admin1234',
            ]
        );

        WorkshopSettings::getSolo();
        if (! SiteContent::exists()) {
            $content = SiteContent::getSolo();
            $content->is_published = true;
            $content->save();
        }
    }
}
