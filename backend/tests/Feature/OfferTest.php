<?php

namespace Tests\Feature;

use App\Models\Offer;
use App\Models\Service;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** العروض: الإضافة بصورة، الظهور حسب المدة، التعديل بـ _method، والحذف. */
class OfferTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('uploads');
        $this->admin = User::create(['name' => 'boss', 'username' => 'boss', 'email' => 'boss@test.com',
            'role' => 'admin', 'password' => 'Str0ng!Initial9']);
    }

    private function day(int $offset): string
    {
        return now(config('app.timezone'))->addDays($offset)->toDateString();
    }

    public function test_admin_creates_offer_with_webp_image_and_it_shows_publicly(): void
    {
        $service = Service::create(['name_ar' => 'تغيير زيت', 'name_en' => 'Oil change', 'duration_minutes' => 30]);

        $res = $this->actingAs($this->admin)->post('/api/admin/offers/', [
            'title_ar' => 'خصم الشتا على تغيير الزيت',
            'description_ar' => 'زيت وفلتر وفحص 20 نقطة',
            'price' => '450',
            'old_price' => '600',
            'service_id' => (string) $service->id,
            'starts_on' => '',
            'ends_on' => $this->day(10),
            'is_active' => 'true',
            'image' => UploadedFile::fake()->image('offer.webp', 800, 600),
        ], ['Accept' => 'application/json']);

        $res->assertCreated()->assertJsonPath('status', 'live')->assertJsonPath('service_name_ar', 'تغيير زيت');
        $path = str_replace('/uploads/', '', $res->json('image'));
        $this->assertStringStartsWith('offers/', $path);
        Storage::disk('uploads')->assertExists($path);

        $this->getJson('/api/offers/')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.title_ar', 'خصم الشتا على تغيير الزيت')
            ->assertJsonPath('0.price', '450.00')
            ->assertJsonMissingPath('0.is_active');
    }

    public function test_only_live_offers_are_public_and_admin_sees_status(): void
    {
        Offer::create(['title_ar' => 'ساري', 'is_active' => true, 'starts_on' => $this->day(-1), 'ends_on' => $this->day(0)]);
        Offer::create(['title_ar' => 'لسه', 'is_active' => true, 'starts_on' => $this->day(2)]);
        Offer::create(['title_ar' => 'خلص', 'is_active' => true, 'ends_on' => $this->day(-1)]);
        Offer::create(['title_ar' => 'متخفي', 'is_active' => false]);

        $this->getJson('/api/offers/')->assertOk()->assertJsonCount(1)->assertJsonPath('0.title_ar', 'ساري');

        $statuses = collect($this->actingAs($this->admin)->getJson('/api/admin/offers/')->assertOk()->json())
            ->pluck('status', 'title_ar')->all();
        ksort($statuses);
        $expected = ['ساري' => 'live', 'لسه' => 'scheduled', 'خلص' => 'expired', 'متخفي' => 'hidden'];
        ksort($expected);
        $this->assertSame($expected, $statuses);
    }

    public function test_dates_and_prices_must_make_sense(): void
    {
        $this->actingAs($this->admin)->postJson('/api/admin/offers/', [
            'title_ar' => 'x', 'starts_on' => $this->day(5), 'ends_on' => $this->day(1),
        ])->assertStatus(400)->assertJsonStructure(['ends_on']);

        $this->actingAs($this->admin)->postJson('/api/admin/offers/', [
            'title_ar' => 'x', 'price' => 500, 'old_price' => 400,
        ])->assertStatus(400)->assertJsonStructure(['old_price']);

        $this->actingAs($this->admin)->post('/api/admin/offers/', [
            'title_ar' => 'x', 'image' => UploadedFile::fake()->create('evil.php', 10, 'application/x-php'),
        ], ['Accept' => 'application/json'])->assertStatus(400)->assertJsonStructure(['image']);
    }

    public function test_update_with_new_image_via_method_spoofing_replaces_old_file(): void
    {
        $old = UploadedFile::fake()->image('a.webp')->store('offers', 'uploads');
        $offer = Offer::create(['title_ar' => 'قديم', 'image' => $old]);

        // نفس اللي الواجهة بتعمله: POST + _method=PATCH عشان PHP يقرا الملف
        $res = $this->actingAs($this->admin)->post("/api/admin/offers/{$offer->id}/", [
            '_method' => 'PATCH',
            'title_ar' => 'جديد',
            'image' => UploadedFile::fake()->image('b.webp'),
        ], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('title_ar', 'جديد');

        Storage::disk('uploads')->assertMissing($old);
        Storage::disk('uploads')->assertExists(str_replace('/uploads/', '', $res->json('image')));

        $this->actingAs($this->admin)->patchJson("/api/admin/offers/{$offer->id}/", ['remove_image' => true])
            ->assertOk()->assertJsonPath('image', null);

        $this->actingAs($this->admin)->deleteJson("/api/admin/offers/{$offer->id}/")->assertOk();
        $this->assertDatabaseMissing('offers', ['id' => $offer->id]);
    }

    public function test_staff_cannot_manage_offers(): void
    {
        $staff = User::create(['name' => 'clerk', 'username' => 'clerk', 'email' => 'clerk@test.com',
            'role' => 'staff', 'password' => 'Str0ng!Initial9']);
        $this->actingAs($staff)->postJson('/api/admin/offers/', ['title_ar' => 'x'])->assertStatus(403);
    }
}
