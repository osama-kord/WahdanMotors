<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Location;
use App\Models\Service;
use App\Models\SiteContent;
use App\Models\User;
use App\Models\WorkshopSettings;
use Carbon\Carbon;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkshopFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Accept-Language', 'ar');

        config([
            'services.callmebot.apikey' => '',
            'services.whatsapp.api_url' => '',
            'services.whatsapp.token' => '',
        ]);

        $settings = WorkshopSettings::getSolo();
        $settings->hours = collect(range(0, 6))
            ->map(fn ($day) => ['day' => $day, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])
            ->all();
        $settings->save();
    }

    private function makeUser(string $role, string $username, string $password = 'Str0ng!Initial9'): User
    {
        return User::create([
            'name' => $username,
            'username' => $username,
            'email' => $username.'@test.com',
            'role' => $role,
            'password' => $password,
        ]);
    }

    private function makeService(): Service
    {
        return Service::create([
            'name_ar' => 'خدمة',
            'name_en' => 'Service',
            'description_ar' => '',
            'description_en' => '',
            'duration_minutes' => 30,
            'price' => 350,
            'is_active' => true,
            'sort_order' => 0,
        ]);
    }

    /** تاريخ جاي فيه اليوم isoDay (1=الاثنين ... 7=الأحد) وبعده اليوم الحالي */
    private function nextWeekday(int $isoDay): Carbon
    {
        $day = Carbon::today()->addDay();
        while ((int) $day->dayOfWeekIso !== $isoDay) {
            $day->addDay();
        }

        return $day;
    }

    private function setHours(array $closedDays = [], string $open = '09:00', string $close = '18:00'): WorkshopSettings
    {
        $settings = WorkshopSettings::getSolo();
        $settings->hours = collect(range(0, 6))->map(fn ($day) => [
            'day' => $day,
            'closed' => in_array($day, $closedDays, true),
            'open' => $open,
            'close' => $close,
        ])->all();
        $settings->save();

        return $settings;
    }

    private function bookingPayload(Service $service, Carbon $date, string $time): array
    {
        return [
            'service' => $service->id,
            'customer_name' => 'عميل اختبار',
            'phone' => '01001234567',
            'car_type' => 'Toyota',
            'car_model' => 'Corolla',
            'plate_number' => 'ABC123',
            'notes' => '',
            'preferred_date' => $date->format('Y-m-d'),
            'preferred_time' => $time,
        ];
    }

    // ===== site-info =====

    public function test_site_info_defaults_and_location(): void
    {
        Location::create([
            'name_ar' => 'ورشة وهدان',
            'name_en' => 'Wahdan Workshop',
            'address_ar' => 'القاهرة',
            'address_en' => 'Cairo',
            'phone' => '+201000000000',
            'whatsapp' => '',
            'latitude' => 30.0444,
            'longitude' => 31.2357,
            'google_maps_url' => 'https://maps.example.com',
            'is_active' => true,
            'sort_order' => 1,
        ]);

        $this->getJson('/api/site-info/?lang=en')
            ->assertOk()
            ->assertJsonPath('published', false)
            ->assertJsonPath('location.name', 'Wahdan Workshop')
            ->assertJsonPath('location.address', 'Cairo')
            ->assertJsonPath('phone', '+201000000000')
            ->assertJsonPath('whatsapp', '+201000000000')
            ->assertJsonPath('content.hero_title_ar', 'سيارتك تستاهل')
            ->assertJsonPath('hours.open_time', '09:00')
            ->assertJsonPath('hours.working_days', [0, 1, 2, 3, 4, 5, 6])
            ->assertJsonPath('opening_hours.0.closed', false);
    }

    // ===== availability + booking slot enforcement =====

    public function test_availability_slots_and_counts(): void
    {
        $this->setHours(open: '09:00', close: '12:00');
        $monday = $this->nextWeekday(1);
        $service = $this->makeService();

        Booking::create([
            'service_id' => $service->id,
            'customer_name' => 'محجوز',
            'phone' => '01001234567',
            'car_type' => 'Kia',
            'car_model' => 'Rio',
            'plate_number' => '',
            'notes' => '',
            'preferred_date' => $monday->format('Y-m-d'),
            'preferred_time' => '09:00',
            'status' => 'pending',
        ]);

        $this->getJson('/api/availability/?date='.$monday->format('Y-m-d'))
            ->assertOk()
            ->assertJsonPath('is_working_day', true)
            ->assertJsonPath('open_time', '09:00')
            ->assertJsonPath('close_time', '12:00')
            ->assertJsonPath('slots.0.time', '09:00')
            ->assertJsonPath('slots.0.booked', 1)
            ->assertJsonPath('slots.0.available', true)
            ->assertJsonCount(3, 'slots');

        $this->getJson('/api/availability/?date=not-a-date')
            ->assertStatus(400)
            ->assertJsonPath('detail', 'تاريخ غير صحيح');
    }

    public function test_next_available_slot_skips_past_full_and_closed(): void
    {
        // الاثنين 11:30 بتوقيت القاهرة: مواعيد النهارده كلها عدّت
        Carbon::setTestNow(Carbon::parse('2026-12-14 11:30', 'Africa/Cairo'));
        try {
            // الثلاثاء (1) إجازة، فأقرب يوم الأربعاء
            $settings = $this->setHours(closedDays: [1], open: '09:00', close: '12:00');
            $settings->max_per_slot = 1;
            $settings->save();
            $service = $this->makeService();
            Booking::create([
                'service_id' => $service->id, 'customer_name' => 'محجوز', 'phone' => '01001234567',
                'car_type' => 'Kia', 'car_model' => 'Rio', 'plate_number' => '', 'notes' => '',
                'preferred_date' => '2026-12-16', 'preferred_time' => '09:00', 'status' => 'confirmed',
            ]);

            $this->getJson('/api/availability/next/')
                ->assertOk()
                ->assertJsonPath('next.date', '2026-12-16')
                ->assertJsonPath('next.time', '10:00');

            // كل الأيام إجازة: مفيش ميعاد
            $this->setHours(closedDays: [0, 1, 2, 3, 4, 5, 6]);
            $this->getJson('/api/availability/next/')->assertOk()->assertJsonPath('next', null);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_booking_rejected_on_closed_day_and_full_slot(): void
    {
        $service = $this->makeService();
        $sunday = $this->nextWeekday(7); // الأحد = 6 في نظام الاثنين=0
        $this->setHours(closedDays: [6]);

        $this->postJson('/api/bookings/', $this->bookingPayload($service, $sunday, '10:00'))
            ->assertStatus(400)
            ->assertJsonPath('preferred_time.0', 'المركز مقفول في اليوم ده، اختار يوم تاني');

        // ميعاد مليان: max_per_slot = 1
        $monday = $this->nextWeekday(1);
        $settings = WorkshopSettings::getSolo();
        $settings->max_per_slot = 1;
        $settings->save();

        $this->postJson('/api/bookings/', $this->bookingPayload($service, $monday, '10:00'))
            ->assertStatus(201);

        // نفس الموبايل والميعاد بالظبط = إعادة الحجز الأول (حماية الضغطتين)، مش خطأ سعة
        $this->postJson('/api/bookings/', $this->bookingPayload($service, $monday, '10:00'))
            ->assertOk()
            ->assertJsonPath('status', 'pending');

        // عميل تاني في نفس الميعاد المليان = خطأ سعة
        $third = $this->bookingPayload($service, $monday, '10:00');
        $third['phone'] = '01098765432';
        $this->postJson('/api/bookings/', $third)
            ->assertStatus(400)
            ->assertJsonPath('preferred_time.0', 'الميعاد ده مكتمل، اختار وقت تاني');

        // بره مواعيد العمل
        $this->postJson('/api/bookings/', $this->bookingPayload($service, $monday, '20:00'))
            ->assertStatus(400)
            ->assertJsonPath('preferred_time.0', 'مواعيد العمل من 09:00 إلى 18:00');
    }

    // ===== recovery codes =====

    public function test_recovery_issue_status_and_reset_flow(): void
    {
        $user = $this->makeUser('staff', 'workshopboss');

        $this->actingAs($user)
            ->postJson('/api/auth/recovery/issue/', [])
            ->assertStatus(400)
            ->assertJsonPath('errors.current_password.0.code', 'current_password_required');

        $this->actingAs($user)
            ->postJson('/api/auth/recovery/issue/', ['current_password' => 'wrong-password'])
            ->assertStatus(400)
            ->assertJsonPath('errors.current_password.0.code', 'wrong_current_password');

        $issue = $this->actingAs($user)
            ->postJson('/api/auth/recovery/issue/', ['current_password' => 'Str0ng!Initial9'])
            ->assertOk();
        $code = $issue->json('code');
        $this->assertMatchesRegularExpression('/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}(-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}){4}$/', $code);

        $this->actingAs($user)
            ->getJson('/api/auth/recovery/')
            ->assertOk()
            ->assertJsonPath('has_code', true);

        // كود غلط 5 مرات: الخامس بيقفل، والسادس 429
        for ($i = 0; $i < 5; $i++) {
            $this->postJson('/api/auth/recovery/reset/', [
                'username' => 'workshopboss',
                'code' => 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA',
                'password' => 'N3w!StrongPass',
                'confirm_password' => 'N3w!StrongPass',
            ])->assertStatus(400)
                ->assertJsonPath('errors.code.0.code', 'invalid_code');
        }

        $locked = $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'workshopboss',
            'code' => $code,
            'password' => 'N3w!StrongPass',
            'confirm_password' => 'N3w!StrongPass',
        ])->assertStatus(429)
            ->assertJsonPath('errors.detail.0.code', 'too_many_attempts');
        $this->assertGreaterThan(0, $locked->json('retry_after'));
    }

    public function test_recovery_reset_success_replaces_code_and_password(): void
    {
        $user = $this->makeUser('admin', 'theadmin');

        $code = $this->actingAs($user)
            ->postJson('/api/auth/recovery/issue/', ['current_password' => 'Str0ng!Initial9'])
            ->assertOk()->json('code');

        // كلمة مرور ضعيفة + تأكيد مختلف: الكود ما بيستهلكش
        $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'theadmin',
            'code' => $code,
            'password' => '123',
            'confirm_password' => '456',
        ])->assertStatus(400)
            ->assertJsonPath('errors.password.0.code', 'password_mismatch');

        // كلمة مرور شائعة
        $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'theadmin',
            'code' => $code,
            'password' => 'password',
            'confirm_password' => 'password',
        ])->assertStatus(400);

        $reset = $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'theadmin',
            'code' => $code,
            'password' => 'N3w!StrongPass',
            'confirm_password' => 'N3w!StrongPass',
        ])->assertOk()
            ->assertJsonPath('username', 'theadmin');

        $newCode = $reset->json('code');
        $this->assertNotSame($code, $newCode);

        // الدخول بالباسورد الجديد شغال، والكود القديم ما بقاش ينفع
        $this->postJson('/api/auth/login/', [
            'username' => 'theadmin',
            'password' => 'N3w!StrongPass',
        ])->assertOk();

        $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'theadmin',
            'code' => $code,
            'password' => 'An0ther!Strong9',
            'confirm_password' => 'An0ther!Strong9',
        ])->assertStatus(400)
            ->assertJsonPath('errors.code.0.code', 'invalid_code');

        // اسم مستخدم مش موجود: نفس الرد
        $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'nobodyhere',
            'code' => $newCode,
            'password' => 'N3w!StrongPass',
            'confirm_password' => 'N3w!StrongPass',
        ])->assertStatus(400)
            ->assertJsonPath('errors.code.0.code', 'invalid_code');
    }

    // ===== account =====

    public function test_account_change_username_and_password(): void
    {
        $user = $this->makeUser('staff', 'origuser');
        $this->makeUser('staff', 'takenname');

        $this->actingAs($user)
            ->getJson('/api/auth/account/')
            ->assertOk()
            ->assertJsonPath('username', 'origuser')
            ->assertJsonPath('password_min_length', 8);

        // مفيش تغيير
        $this->actingAs($user)
            ->postJson('/api/auth/account/', ['current_password' => 'Str0ng!Initial9'])
            ->assertStatus(400)
            ->assertJsonPath('errors.detail.0.code', 'nothing_to_change');

        // اسم مستخدم متاخد
        $this->actingAs($user)
            ->postJson('/api/auth/account/', [
                'current_password' => 'Str0ng!Initial9',
                'username' => 'TakenName',
            ])->assertStatus(400)
            ->assertJsonPath('errors.username.0.code', 'username_taken');

        // تغيير الاسم والباسورد. اللي عنده كود استعادة بياخد واحد جديد بدله
        \App\Support\RecoveryCodes::issue($user);
        $account = $this->actingAs($user)
            ->postJson('/api/auth/account/', [
                'current_password' => 'Str0ng!Initial9',
                'username' => 'newname9',
                'password' => 'Ch4nged!Strong',
                'confirm_password' => 'Ch4nged!Strong',
            ])->assertOk()
            ->assertJsonPath('username', 'newname9')
            ->assertJsonPath('changed', ['username', 'password']);
        $this->assertNotEmpty($account->json('recovery_code'));

        // الجلسة لسه شغالة بعد تغيير الباسورد
        $this->actingAs($user)->getJson('/api/auth/account/')
            ->assertOk()->assertJsonPath('username', 'newname9');

        $this->postJson('/api/auth/login/', [
            'username' => 'newname9',
            'password' => 'Ch4nged!Strong',
        ])->assertOk();
    }

    // ===== site content admin =====

    public function test_site_content_admin_permissions_and_validation(): void
    {
        $staff = $this->makeUser('staff', 'contentstaff');
        $admin = $this->makeUser('admin', 'contentadmin');

        $this->actingAs($staff)->getJson('/api/admin/site-content/')
            ->assertStatus(403);

        $this->actingAs($admin)->getJson('/api/admin/site-content/')
            ->assertOk()
            ->assertJsonPath('is_published', false)
            ->assertJsonPath('hero_title_ar', 'سيارتك تستاهل');

        // العنوان الرئيسي مطلوب
        $this->actingAs($admin)
            ->patchJson('/api/admin/site-content/', ['hero_title_ar' => '   '])
            ->assertStatus(400)
            ->assertJsonPath('hero_title_ar.0', 'العنوان الرئيسي مطلوب');

        // عنصر من غير عربي مرفوض
        $this->actingAs($admin)
            ->patchJson('/api/admin/site-content/', [
                'trust_items' => [['ar' => '', 'en' => 'Only English']],
            ])->assertStatus(400)
            ->assertJsonPath('trust_items.0', 'نقاط الثقة: الصيغة العربي مطلوبة في كل عنصر');

        // عناصر فاضية بتتخطى، والنشر بيشتغل في site-info
        $this->actingAs($admin)
            ->patchJson('/api/admin/site-content/', [
                'trust_items' => [['ar' => 'ثقة', 'en' => 'Trust'], ['ar' => '', 'en' => '']],
                'is_published' => true,
            ])->assertOk()
            ->assertJsonPath('is_published', true)
            ->assertJsonCount(1, 'trust_items')
            ->assertJsonPath('trust_items.0.ar', 'ثقة');

        $this->getJson('/api/site-info/')
            ->assertOk()
            ->assertJsonPath('published', true)
            ->assertJsonPath('content.hero_title_ar', 'سيارتك تستاهل');
    }

    public function test_landing_sections_start_empty_and_are_validated(): void
    {
        Storage::fake('uploads');
        $admin = $this->makeUser('admin', 'landingadmin');
        $staff = $this->makeUser('staff', 'landingstaff');

        // فاضية في الأول، فالأقسام مبتظهرش في الرئيسية
        $this->getJson('/api/site-info/')->assertOk()
            ->assertJsonPath('content.stats', [])
            ->assertJsonPath('content.testimonials', [])
            ->assertJsonPath('content.brands', [])
            ->assertJsonPath('content.faqs', [])
            ->assertJsonPath('content.reviews_url', '')
            ->assertJsonPath('content.images.spotlight', null);

        $patch = fn (array $body) => $this->actingAs($admin)->patchJson('/api/admin/site-content/', $body);

        $patch(['stats' => [['value' => 'كتير', 'suffix' => '+', 'label_ar' => 'سنة خبرة', 'label_en' => '']]])
            ->assertStatus(400)->assertJsonPath('stats.0', 'الأرقام: الرقم لازم يكون رقم بس (زي 15 أو 4.8)');
        $patch(['stats' => [['value' => '', 'suffix' => '', 'label_ar' => 'سنة خبرة', 'label_en' => '']]])
            ->assertStatus(400);
        $patch(['testimonials' => [['name' => 'أحمد', 'car' => '', 'rating' => '7', 'text_ar' => 'ممتاز', 'text_en' => '']]])
            ->assertStatus(400)->assertJsonPath('testimonials.0', 'آراء العملاء: التقييم من 1 لـ 5 نجوم');
        $patch(['testimonials' => [['name' => '', 'car' => '', 'rating' => '5', 'text_ar' => 'ممتاز', 'text_en' => '']]])
            ->assertStatus(400);
        $patch(['brands' => [['name' => '']], 'faqs' => []])->assertOk()->assertJsonCount(0, 'brands');
        $patch(['faqs' => [['q_ar' => 'فيه ضمان؟', 'q_en' => '', 'a_ar' => '', 'a_en' => '']]])
            ->assertStatus(400);

        foreach (['javascript:alert(1)', 'https://evil.com/google.com', 'https://google.com.evil.com/x', 'https://google.ev.il/'] as $bad) {
            $patch(['reviews_url' => $bad])->assertStatus(400);
        }

        $patch([
            'stats' => [['value' => '4.8', 'suffix' => '', 'label_ar' => 'تقييم جوجل', 'label_en' => 'Google rating']],
            'testimonials' => [['name' => 'محمد', 'car' => 'هيونداي فيرنا', 'rating' => '5', 'text_ar' => 'شغل نضيف', 'text_en' => '']],
            'brands' => [['name' => 'Toyota'], ['name' => 'هيونداي']],
            'faqs' => [['q_ar' => 'فيه ضمان؟', 'q_en' => '', 'a_ar' => 'أيوه على قطع الغيار', 'a_en' => '']],
            'reviews_url' => 'https://maps.app.goo.gl/abc123',
        ])->assertOk()->assertJsonPath('stats.0.value', '4.8');
        $patch(['reviews_url' => 'https://www.google.com.eg/maps/place/x'])->assertOk();

        $this->getJson('/api/site-info/')->assertOk()
            ->assertJsonPath('content.testimonials.0.name', 'محمد')
            ->assertJsonPath('content.brands.1.name', 'هيونداي')
            ->assertJsonPath('content.faqs.0.a_ar', 'أيوه على قطع الغيار')
            ->assertJsonPath('content.reviews_url', 'https://www.google.com.eg/maps/place/x');

        // صورة قسم الفحص: المدير بس، وبتترفع وتتمسح
        $this->actingAs($staff)->post('/api/admin/site-images/spotlight/',
            ['image' => UploadedFile::fake()->image('x.jpg')], ['Accept' => 'application/json'])->assertStatus(403);
        $this->actingAs($admin)->post('/api/admin/site-images/spotlight/',
            ['image' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')], ['Accept' => 'application/json'])->assertStatus(400);
        $res = $this->actingAs($admin)->post('/api/admin/site-images/spotlight/',
            ['image' => UploadedFile::fake()->image('inside.jpg', 800, 600)], ['Accept' => 'application/json'])->assertOk();
        $path = substr($res->json('images.spotlight'), strlen('/uploads/'));
        Storage::disk('uploads')->assertExists($path);
        $this->getJson('/api/site-info/')->assertJsonPath('content.images.spotlight', '/uploads/'.$path);

        $this->actingAs($admin)->deleteJson('/api/admin/site-images/spotlight/')
            ->assertOk()->assertJsonPath('images.spotlight', null);
        Storage::disk('uploads')->assertMissing($path);
    }

    // ===== audit log =====

    public function test_audit_log_records_recovery_and_filters(): void
    {
        $admin = $this->makeUser('admin', 'auditadmin', 'Str0ng!Initial9');
        $staff = $this->makeUser('staff', 'auditstaff');

        $this->actingAs($staff)
            ->getJson('/api/admin/audit-log/')
            ->assertStatus(403);

        $this->actingAs($admin)
            ->postJson('/api/auth/recovery/issue/', ['current_password' => 'Str0ng!Initial9'])
            ->assertOk();

        $this->actingAs($admin)
            ->getJson('/api/admin/audit-log/?action=recovery_issue&user=auditadmin')
            ->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('results.0.username', 'auditadmin')
            ->assertJsonPath('results.0.action', 'recovery_issue')
            ->assertJsonPath('results.0.action_label', 'إصدار كود استعادة')
            ->assertJsonPath('results.0.object_type', 'user')
            ->assertJsonPath('actions.0.value', 'payment_create');
    }
}
