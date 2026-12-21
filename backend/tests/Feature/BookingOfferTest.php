<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Offer;
use App\Models\Service;
use App\Models\User;
use App\Models\WorkOrder;
use App\Models\WorkshopSettings;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BookingOfferTest extends TestCase
{
    use RefreshDatabase;

    private Service $service;

    protected function setUp(): void
    {
        parent::setUp();
        $s = WorkshopSettings::getSolo();
        $s->hours = collect(range(0, 6))->map(fn ($d) => ['day' => $d, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])->all();
        $s->save();
        $this->service = Service::create([
            'name_ar' => 'تغيير زيت', 'name_en' => 'Oil change', 'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 300, 'is_active' => true,
        ]);
    }

    private function book(array $extra = [], string $time = '10:00')
    {
        return $this->postJson('/api/bookings/', array_merge([
            'service' => $this->service->id, 'customer_name' => 'عميل', 'phone' => '01012345678',
            'car_type' => 'Kia', 'car_model' => 'Rio', 'notes' => '',
            'preferred_date' => Carbon::today()->addDay()->toDateString(), 'preferred_time' => $time,
        ], $extra));
    }

    public function test_booking_from_an_offer_keeps_the_offer_even_if_it_changes_later(): void
    {
        $offer = Offer::create(['title_ar' => 'عرض الشتا', 'title_en' => 'Winter', 'description_ar' => '', 'description_en' => '',
            'price' => 999, 'old_price' => 1300, 'service_id' => $this->service->id, 'is_active' => true]);

        $id = $this->book(['offer' => $offer->id])->assertCreated()
            ->assertJsonPath('offer', $offer->id)
            ->assertJsonPath('offer_title', 'عرض الشتا')
            ->assertJsonPath('offer_price', '999.00')
            ->json('id');

        $log = AuditLog::where('action', 'booking_create')->latest('id')->first();
        $this->assertSame('عرض الشتا · 999 جنيه', $log->after['offer']);

        // العرض اتعدّل بعد الحجز: الحجز فاكر اللي العميل حجز عليه
        $offer->update(['title_ar' => 'عرض تاني', 'price' => 1500]);
        $admin = User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@t.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']);
        $this->actingAs($admin)->getJson("/api/admin/bookings/{$id}/")->assertOk()
            ->assertJsonPath('offer_title', 'عرض الشتا')->assertJsonPath('offer_price', '999.00');

        // أمر الشغل بيقول إنه جاي على العرض
        $this->actingAs($admin)->patchJson("/api/admin/bookings/{$id}/", ['status' => 'confirmed'])->assertOk();
        $woId = $this->actingAs($admin)->postJson("/api/admin/bookings/{$id}/convert/")->assertCreated()->json('id');
        $this->assertStringContainsString('حجز على عرض: عرض الشتا · 999 جنيه', WorkOrder::find($woId)->complaint);
    }

    public function test_expired_hidden_or_unknown_offers_are_ignored(): void
    {
        $expired = Offer::create(['title_ar' => 'قديم', 'title_en' => '', 'description_ar' => '', 'description_en' => '',
            'price' => 100, 'is_active' => true, 'ends_on' => Carbon::today()->subDay()->toDateString()]);
        $hidden = Offer::create(['title_ar' => 'مخفي', 'title_en' => '', 'description_ar' => '', 'description_en' => '',
            'price' => 100, 'is_active' => false]);

        foreach ([[$expired->id, '10:00'], [$hidden->id, '11:00'], [99999, '12:00']] as [$offerId, $time]) {
            $this->book(['offer' => $offerId], $time)->assertCreated()
                ->assertJsonPath('offer', null)->assertJsonPath('offer_title', '');
        }
        $this->book([], '13:00')->assertCreated()->assertJsonPath('offer', null);
        $this->assertSame(0, Booking::whereNotNull('offer_id')->count());
    }
}
