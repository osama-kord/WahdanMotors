<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class WorkOrderPhotoTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::create(['name' => $role, 'username' => $role, 'email' => $role.'@test.com',
            'role' => $role, 'password' => 'Str0ng!Initial9']);
    }

    private function order(): WorkOrder
    {
        $customer = Customer::create(['name' => 'عميل', 'phone' => '01001234567']);
        $vehicle = Vehicle::create(['customer_id' => $customer->id, 'make' => 'Kia', 'model' => 'Cerato', 'plate_number' => 'XYZ1']);

        return WorkOrder::create(['customer_id' => $customer->id, 'vehicle_id' => $vehicle->id, 'complaint' => 'صوت في العفشة']);
    }

    public function test_staff_can_add_caption_and_remove_work_order_photos(): void
    {
        Storage::fake('uploads');
        $staff = $this->user('staff');
        $order = $this->order();
        $url = "/api/admin/work-orders/{$order->id}/photos/";

        $this->post($url, ['image' => UploadedFile::fake()->image('p.jpg')], ['Accept' => 'application/json'])
            ->assertForbidden();

        $this->actingAs($staff)->post($url, [], ['Accept' => 'application/json'])->assertStatus(400);
        $this->actingAs($staff)->post($url, ['image' => UploadedFile::fake()->create('x.pdf', 10, 'application/pdf')],
            ['Accept' => 'application/json'])->assertStatus(400);

        $photo = $this->actingAs($staff)->post($url, [
            'image' => UploadedFile::fake()->image('problem.jpg', 800, 600),
            'stage' => 'before', 'caption' => 'تسريب تحت الموتور',
        ], ['Accept' => 'application/json'])->assertCreated()
            ->assertJsonPath('stage', 'before')
            ->assertJsonPath('stage_label', 'عند الاستلام')
            ->assertJsonPath('caption', 'تسريب تحت الموتور')
            ->json();
        $this->assertStringStartsWith('/uploads/work-orders/', $photo['url']);
        Storage::disk('uploads')->assertExists(substr($photo['url'], strlen('/uploads/')));

        // مرحلة مش معروفة بتتحفظ "عند الاستلام"
        $this->actingAs($staff)->post($url, ['image' => UploadedFile::fake()->image('b.jpg'), 'stage' => 'weird'],
            ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('stage', 'before');

        $this->actingAs($staff)->patchJson($url.$photo['id'].'/', ['stage' => 'after', 'caption' => 'بعد التصليح'])
            ->assertOk()->assertJsonPath('stage', 'after')->assertJsonPath('caption', 'بعد التصليح');

        $this->actingAs($staff)->getJson($url)->assertOk()->assertJsonCount(2);

        $this->actingAs($staff)->deleteJson($url.$photo['id'].'/')->assertNoContent();
        Storage::disk('uploads')->assertMissing(substr($photo['url'], strlen('/uploads/')));
        $this->actingAs($staff)->getJson($url)->assertOk()->assertJsonCount(1);

        // صورة من أمر شغل تاني مينفعش تتمسح من هنا
        $other = $this->order();
        $otherPhoto = $this->actingAs($staff)->post("/api/admin/work-orders/{$other->id}/photos/",
            ['image' => UploadedFile::fake()->image('c.jpg')], ['Accept' => 'application/json'])->json('id');
        $this->actingAs($staff)->deleteJson($url.$otherPhoto.'/')->assertNotFound();
    }

    public function test_thumbnail_is_stored_next_to_photo_and_removed_with_it(): void
    {
        Storage::fake('uploads');
        $staff = $this->user('staff');
        $url = "/api/admin/work-orders/{$this->order()->id}/photos/";

        $photo = $this->actingAs($staff)->post($url, [
            'image' => UploadedFile::fake()->image('a.jpg', 1600, 1200),
            'thumb' => UploadedFile::fake()->image('a_t.jpg', 480, 360),
        ], ['Accept' => 'application/json'])->assertCreated()->json();
        $main = substr($photo['url'], strlen('/uploads/'));
        $thumb = substr($photo['thumb_url'], strlen('/uploads/'));
        $this->assertSame(preg_replace('/\.jpg$/', '_t.jpg', $main), $thumb);
        Storage::disk('uploads')->assertExists([$main, $thumb]);

        // مصغّرة من نوع تاني (أو مش صورة) بتتجاهل، والقايمة بتعرض الصورة الكبيرة
        $other = $this->actingAs($staff)->post($url, [
            'image' => UploadedFile::fake()->image('b.jpg'),
            'thumb' => UploadedFile::fake()->image('b_t.png'),
        ], ['Accept' => 'application/json'])->assertCreated()->json();
        $this->assertSame($other['url'], $other['thumb_url']);

        $this->actingAs($staff)->deleteJson($url.$photo['id'].'/')->assertNoContent();
        Storage::disk('uploads')->assertMissing([$main, $thumb]);
    }

    public function test_only_admin_runs_pending_migrations(): void
    {
        $this->actingAs($this->user('staff'))->getJson('/api/admin/system/migrations/')->assertForbidden();
        $this->actingAs($this->user('admin'))->getJson('/api/admin/system/migrations/')
            ->assertOk()->assertJsonPath('pending', []);
    }
}
