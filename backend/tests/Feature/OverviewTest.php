<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\GalleryItem;
use App\Models\Location;
use App\Models\RecoveryCode;
use App\Models\Service;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OverviewTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(string $role, string $username): User
    {
        return User::create([
            'name' => $username,
            'username' => $username,
            'email' => $username.'@test.com',
            'role' => $role,
            'password' => 'Str0ng!Initial9',
        ]);
    }

    private function makeService(): Service
    {
        return Service::create([
            'name_ar' => 'تغيير زيت', 'name_en' => 'Oil change',
            'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 350, 'is_active' => true,
        ]);
    }

    private function book(Service $service, string $date, string $time, string $status = 'pending'): Booking
    {
        return Booking::create([
            'service_id' => $service->id,
            'customer_name' => 'أحمد', 'phone' => '01012345678',
            'car_type' => 'Hyundai', 'car_model' => 'Elantra',
            'preferred_date' => $date, 'preferred_time' => $time, 'status' => $status,
        ]);
    }

    public function test_requires_login(): void
    {
        $this->getJson('/api/admin/overview/')->assertStatus(403);
    }

    public function test_today_summary_counts_and_order(): void
    {
        $service = $this->makeService();
        $today = Carbon::today()->toDateString();
        $this->book($service, $today, '14:00', 'confirmed');
        $this->book($service, $today, '10:00');
        $this->book($service, $today, '11:00', 'cancelled');
        $this->book($service, Carbon::tomorrow()->toDateString(), '10:00');

        $res = $this->actingAs($this->makeUser('admin', 'boss'))->getJson('/api/admin/overview/')->assertOk();

        $res->assertJsonPath('today', $today)
            ->assertJsonPath('pending_bookings', 2)
            ->assertJsonPath('tomorrow_bookings', 1)
            ->assertJsonPath('open_work_orders', 0)
            ->assertJsonCount(2, 'today_bookings')
            ->assertJsonPath('today_bookings.0.time', '10:00')
            ->assertJsonPath('today_bookings.0.service_ar', 'تغيير زيت')
            ->assertJsonPath('today_bookings.1.status', 'confirmed');
    }

    public function test_staff_gets_no_setup_checklist(): void
    {
        $this->actingAs($this->makeUser('staff', 'worker'))->getJson('/api/admin/overview/')
            ->assertOk()->assertJsonPath('setup', null);
    }

    public function test_setup_checklist_tracks_site_data(): void
    {
        $admin = $this->makeUser('admin', 'boss');
        $service = $this->makeService();
        $location = Location::create(['name_ar' => 'المركز', 'phone' => '0403354820', 'is_active' => true]);

        $setup = fn () => collect($this->actingAs($admin)->getJson('/api/admin/overview/')->assertOk()->json('setup'))
            ->keyBy('key');

        $s = $setup();
        $this->assertSame(['recovery', 'notify', 'whatsapp', 'prices', 'gallery', 'spotlight'], $s->keys()->all());
        $this->assertFalse($s['whatsapp']['done'], 'a landline alone has no WhatsApp');
        $this->assertFalse($s['prices']['done']);
        $this->assertFalse($s['gallery']['done']);
        $this->assertFalse($s['recovery']['done']);

        $location->update(['mobile' => '01012345678']);
        Carbon::setTestNow(now()->addMinutes(5));
        $service->update(['price' => 400]);
        foreach (range(1, 3) as $i) {
            GalleryItem::create(['kind' => 'photo', 'title_ar' => "صورة $i", 'image' => "gallery/$i.webp", 'is_active' => true]);
        }
        RecoveryCode::create(['user_id' => $admin->id, 'code_hash' => 'x']);
        Carbon::setTestNow();

        $s = $setup();
        $this->assertTrue($s['whatsapp']['done']);
        $this->assertTrue($s['prices']['done']);
        $this->assertTrue($s['gallery']['done']);
        $this->assertSame(3, $s['gallery']['count']);
        $this->assertTrue($s['recovery']['done']);
        $this->assertFalse($s['spotlight']['done']);
    }
}
