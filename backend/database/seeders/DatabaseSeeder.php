<?php

namespace Database\Seeders;

use App\Models\Location;
use App\Models\Service;
use App\Models\SiteContent;
use App\Models\User;
use App\Models\WorkshopSettings;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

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
            ['name_ar' => 'مركز وهدان موتورز'],
            [
                'name_en' => 'Wahdan Motors Center',
                'address_ar' => 'طنطا - شارع نجف الجامعة، أمام كلية طب الأسنان',
                'address_en' => 'Nagaf El-Gamaa St., opposite the Faculty of Dentistry, Tanta, Egypt',
                'phone' => '0403354820',
                // دبوس "وهدان موتورز" على جوجل ماب
                'latitude' => 30.7985111,
                'longitude' => 30.9887814,
                'google_maps_url' => 'https://maps.app.goo.gl/GrxwkzB1ZEZvRGYf7',
                'facebook_url' => 'https://www.facebook.com/wahdanmotors',
                'is_active' => true,
            ]
        );

        // Fixed admin account. firstOrCreate: the username is always "admin",
        // but the password/email are only set on first creation so re-seeding
        // never overwrites a password the admin later changed or reset.
        // Initial admin password: from ADMIN_INITIAL_PASSWORD, otherwise a random one
        // printed once below. Never commit a real password to the repository.
        $password = (string) env('ADMIN_INITIAL_PASSWORD', '');
        $generated = $password === '';
        if ($generated) {
            $password = Str::password(16, symbols: false);
        }

        $admin = User::firstOrCreate(
            ['username' => 'admin'],
            [
                'name' => 'admin',
                'email' => 'osamagamalmohammed@gmail.com',
                'phone' => null,
                'role' => 'admin',
                'password' => $password,
            ]
        );

        if ($admin->wasRecentlyCreated && ! User::where('is_owner', true)->exists()) {
            $admin->forceFill(['is_owner' => true])->save();
        }

        if ($admin->wasRecentlyCreated && $generated && $this->command) {
            $this->command->warn("Admin account created: username=admin password={$password}");
            $this->command->warn('Save this password now and change it after the first login.');
        }

        WorkshopSettings::getSolo();
        if (! SiteContent::exists()) {
            $content = SiteContent::getSolo();
            $content->is_published = true;
            $content->save();
        }
    }
}
