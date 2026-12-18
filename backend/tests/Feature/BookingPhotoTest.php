<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Service;
use App\Models\User;
use App\Models\WorkOrderPhoto;
use App\Models\WorkshopSettings;
use App\Support\ImageUpload;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BookingPhotoTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('uploads');
        $s = WorkshopSettings::getSolo();
        $s->hours = collect(range(0, 6))->map(fn ($d) => ['day' => $d, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])->all();
        $s->save();
    }

    private function payload(array $extra = []): array
    {
        $service = Service::first() ?? Service::create([
            'name_ar' => 'فحص', 'name_en' => 'Check', 'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 100, 'is_active' => true,
        ]);

        return array_merge([
            'service' => $service->id, 'customer_name' => 'عميل', 'phone' => '01012345678',
            'car_type' => 'Kia', 'car_model' => 'Rio', 'notes' => 'لمبة الموتور منورة',
            'preferred_date' => Carbon::today()->addDay()->toDateString(), 'preferred_time' => '10:00',
        ], $extra);
    }

    public function test_customer_can_attach_photos_and_they_follow_the_booking_to_the_work_order(): void
    {
        $res = $this->post('/api/bookings/', $this->payload([
            'photos' => [UploadedFile::fake()->image('a.jpg', 1600, 1200), UploadedFile::fake()->image('b.jpg')],
            'photos_thumb' => [UploadedFile::fake()->image('a_t.jpg', 480, 360)],
        ]), ['Accept' => 'application/json'])->assertCreated();
        $booking = Booking::findOrFail($res->json('id'));
        $this->assertCount(2, $booking->photos);
        // الأولى ليها مصغّرة، التانية لأ
        $first = $booking->photos[0]->path;
        Storage::disk('uploads')->assertExists([$first, ImageUpload::thumbPath($first)]);
        $this->assertStringStartsWith('bookings/', $first);

        $admin = User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@t.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']);
        $this->actingAs($admin)->getJson("/api/admin/bookings/{$booking->id}/")
            ->assertOk()->assertJsonCount(2, 'photos')
            ->assertJsonPath('photos.0.thumb_url', '/uploads/'.ImageUpload::thumbPath($first));

        // التحويل لأمر شغل بينسخ الصور كـ «عند الاستلام»
        $woId = $this->actingAs($admin)->postJson("/api/admin/bookings/{$booking->id}/convert/")->assertCreated()->json('id');
        $photos = WorkOrderPhoto::where('work_order_id', $woId)->get();
        $this->assertCount(2, $photos);
        $this->assertSame(['before', 'before'], $photos->pluck('stage')->all());
        Storage::disk('uploads')->assertExists([$photos[0]->path, ImageUpload::thumbPath($photos[0]->path)]);

        // مسح صورة أمر الشغل مايمسحش صورة الحجز
        $this->actingAs($admin)->deleteJson("/api/admin/work-orders/{$woId}/photos/{$photos[0]->id}/")->assertNoContent();
        Storage::disk('uploads')->assertExists($first);
    }

    public function test_booking_photos_are_limited_and_must_be_images(): void
    {
        $this->post('/api/bookings/', $this->payload([
            'photos' => array_map(fn ($i) => UploadedFile::fake()->image("p{$i}.jpg"), range(1, 4)),
        ]), ['Accept' => 'application/json'])->assertStatus(400)->assertJsonStructure(['photos']);

        $this->post('/api/bookings/', $this->payload([
            'photos' => [UploadedFile::fake()->create('evil.svg', 5, 'image/svg+xml')],
        ]), ['Accept' => 'application/json'])->assertStatus(400);

        $this->post('/api/bookings/', $this->payload([
            'photos' => [UploadedFile::fake()->image('big.jpg')->size(4000)],
        ]), ['Accept' => 'application/json'])->assertStatus(400);

        $this->assertSame(0, Booking::count());
        $this->assertSame([], Storage::disk('uploads')->allFiles());

        // من غير صور الحجز عادي زي الأول
        $this->postJson('/api/bookings/', $this->payload())->assertCreated();
    }
}
