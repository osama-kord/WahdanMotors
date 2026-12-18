<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Part;
use App\Models\Service;
use App\Models\User;
use App\Models\WorkshopSettings;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkshopSummaryTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        // خميس 17 ديسمبر 2026، الساعة 11 الصبح (بتوقيت مصر)
        $this->travelTo(Carbon::create(2026, 12, 17, 11, 0, 0));
        $s = WorkshopSettings::getSolo();
        $s->hours = collect(range(0, 6))->map(fn ($d) => ['day' => $d, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])->all();
        $s->save();
        $this->admin = User::create(['name' => 'a', 'username' => 'wahdan', 'email' => 'a@t.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']);
    }

    private function service(): Service
    {
        return Service::first() ?? Service::create([
            'name_ar' => 'تغيير زيت', 'name_en' => 'Oil', 'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 350, 'is_active' => true,
        ]);
    }

    private function book(string $phone = '01012345678', string $time = '10:00'): int
    {
        return $this->postJson('/api/bookings/', [
            'service' => $this->service()->id, 'customer_name' => 'أحمد', 'phone' => $phone,
            'car_type' => 'Kia', 'car_model' => 'Rio',
            'preferred_date' => Carbon::today()->addDay()->toDateString(), 'preferred_time' => $time,
        ])->assertCreated()->json('id');
    }

    public function test_a_full_day_shows_up_in_the_summary_and_the_timeline(): void
    {
        // امبارح: حجز واحد عشان المقارنة
        $this->travelTo(Carbon::create(2026, 12, 16, 15, 0, 0));
        $this->book('01099990000', '12:00');
        $this->travelTo(Carbon::create(2026, 12, 17, 11, 0, 0));

        // النهارده: عميل حجز من الموقع ← اتحول أمر شغل ← شغل ← فاتورة ← دفع
        $bookingId = $this->book();
        $this->travel(5)->minutes();
        $wo = $this->actingAs($this->admin)->postJson("/api/admin/bookings/{$bookingId}/convert/")->assertCreated()->json();
        $this->postJson("/api/admin/work-orders/{$wo['id']}/items/", ['description' => 'تغيير زيت', 'quantity' => 1, 'unit_price' => 400])->assertCreated();
        $this->patchJson("/api/admin/work-orders/{$wo['id']}/", ['diagnosis' => 'الزيت قديم'])->assertOk();
        $this->patchJson("/api/admin/work-orders/{$wo['id']}/", ['status' => 'in_progress'])->assertOk();
        $this->patchJson("/api/admin/work-orders/{$wo['id']}/", ['status' => 'done'])->assertOk();
        $inv = $this->postJson("/api/admin/work-orders/{$wo['id']}/invoice/")->assertCreated()->json();
        $this->patchJson("/api/admin/invoices/{$inv['id']}/", ['status' => 'sent'])->assertOk();
        $this->postJson("/api/admin/invoices/{$inv['id']}/pay/", ['amount' => 400, 'method' => 'cash'])->assertOk();

        $res = $this->getJson('/api/admin/workshop/summary/?period=today')->assertOk();
        $res->assertJsonPath('from', '2026-12-17')->assertJsonPath('to', '2026-12-17')
            ->assertJsonPath('current.bookings', 1)
            ->assertJsonPath('before.bookings', 1)
            ->assertJsonPath('current.cars_in', 1)
            ->assertJsonPath('current.cars_done', 1)
            ->assertJsonPath('current.work_value', '400.00')
            ->assertJsonPath('current.collected', '400.00')
            ->assertJsonPath('current.invoices', 1)
            ->assertJsonPath('current.new_customers', 1)
            ->assertJsonPath('lists.services.0.name', 'تغيير زيت')
            ->assertJsonPath('now.in_workshop', 1)
            ->assertJsonPath('now.owed', '0.00');

        $actions = collect($res->json('timeline'))->pluck('action')->all();
        foreach (['booking_create', 'customer_save', 'work_order_create', 'work_order_item', 'work_order_edit',
            'work_order_status', 'invoice_create', 'invoice_status', 'payment_create'] as $a) {
            $this->assertContains($a, $actions, "مفيش {$a} في الخط الزمني");
        }
        // الحجز جه من الموقع: من غير مستخدم
        $bookingRow = collect($res->json('timeline'))->firstWhere('action', 'booking_create');
        $this->assertSame('', $bookingRow['username']);
        $this->assertSame('#'.$bookingId.' أحمد', $bookingRow['label']);
        // تعديل التشخيص اتسجّل بقبل وبعد، وتاريخ الإصدار اللي اتملى أوتوماتيك ما اتسجّلش كتعديل
        $edit = AuditLog::where('action', 'work_order_edit')->first();
        $this->assertSame(['diagnosis' => 'الزيت قديم'], $edit->after);
        $this->assertSame(0, AuditLog::where('action', 'invoice_edit')->count());
        // الأحدث الأول
        $this->assertSame('payment_create', $res->json('timeline.0.action'));
    }

    public function test_periods_and_permissions(): void
    {
        $staff = User::create(['name' => 's', 'username' => 's', 'email' => 's@t.com', 'role' => 'staff', 'password' => 'Str0ng!Initial9']);
        $this->actingAs($staff)->getJson('/api/admin/workshop/summary/')->assertForbidden();

        $this->actingAs($this->admin);
        // الأسبوع بيبدأ السبت
        $this->getJson('/api/admin/workshop/summary/?period=week')->assertOk()
            ->assertJsonPath('from', '2026-12-12')->assertJsonPath('to', '2026-12-17')
            ->assertJsonPath('previous.from', '2026-12-05')->assertJsonPath('previous.to', '2026-12-10');
        $this->getJson('/api/admin/workshop/summary/?period=month')->assertOk()
            ->assertJsonPath('from', '2026-12-01')->assertJsonPath('previous.from', '2026-11-01')->assertJsonPath('previous.to', '2026-11-17');
        $this->getJson('/api/admin/workshop/summary/?period=last_month')->assertOk()
            ->assertJsonPath('from', '2026-11-01')->assertJsonPath('to', '2026-11-30');
        $this->getJson('/api/admin/workshop/summary/?period=yesterday')->assertOk()
            ->assertJsonPath('from', '2026-12-16')->assertJsonPath('previous.from', '2026-12-15');
        $this->getJson('/api/admin/workshop/summary/?period=custom&from=2026-12-01&to=2026-12-10')->assertOk()
            ->assertJsonPath('previous.from', '2026-11-21')->assertJsonPath('previous.to', '2026-11-30');
        $this->getJson('/api/admin/workshop/summary/?period=custom&from=2026-12-10&to=2026-12-01')->assertStatus(400);
        $this->getJson('/api/admin/workshop/summary/?period=custom&from=bad')->assertStatus(400);
    }

    public function test_master_data_changes_are_logged_with_before_and_after(): void
    {
        $this->postJson('/api/auth/login/', ['username' => 'wahdan', 'password' => 'Str0ng!Initial9'])->assertOk();
        $this->assertDatabaseHas('audit_logs', ['action' => 'login', 'username' => 'wahdan']);

        $service = $this->service();
        $this->actingAs($this->admin)->patchJson("/api/admin/services/{$service->id}/", ['price' => 400])->assertOk();
        $log = AuditLog::where('action', 'service_save')->latest('id')->first();
        $this->assertSame('تغيير زيت', $log->object_label);
        $this->assertEquals(['price' => '350.00'], $log->before);
        $this->assertEquals(['price' => '400.00'], $log->after);
        $this->assertSame('wahdan', $log->username);

        // تغيير المخزن بيتسجّل كـ«تغيير في المخزن» بس، مش كمان «تعديل قطعة»
        $part = Part::create(['code' => 'P1', 'name_ar' => 'فلتر', 'name_en' => 'Filter', 'unit' => 'قطعة',
            'cost_price' => 50, 'sale_price' => 80, 'stock_qty' => 5, 'reorder_level' => 1, 'is_active' => true]);
        $before = AuditLog::where('action', 'part_save')->count();
        $part->update(['stock_qty' => 4]);
        $this->assertSame($before, AuditLog::where('action', 'part_save')->count());

        // تشغيل إضافة: سطر «تشغيل أو إيقاف إضافة» بس، مش «تعديل الإعدادات» كمان
        $settingsLogs = AuditLog::where('action', 'settings_update')->count(); // مواعيد العمل في setUp
        $this->patchJson('/api/admin/addons/', ['audit' => true])->assertOk();
        $this->assertSame($settingsLogs, AuditLog::where('action', 'settings_update')->count());
        $this->assertDatabaseHas('audit_logs', ['action' => 'addon_toggle']);
        // مواعيد العمل: تعديل إعدادات
        $s = WorkshopSettings::getSolo();
        $s->max_per_slot = ((int) $s->max_per_slot) + 1;
        $s->save();
        $this->assertSame($settingsLogs + 1, AuditLog::where('action', 'settings_update')->count());
        $this->assertEquals(['max_per_slot' => $s->max_per_slot], AuditLog::where('action', 'settings_update')->latest('id')->first()->after);

        // حذف خدمة بيتسجّل
        $this->deleteJson("/api/admin/services/{$service->id}/");
        $this->assertDatabaseHas('audit_logs', ['action' => 'delete', 'object_label' => 'تغيير زيت']);
    }
}
