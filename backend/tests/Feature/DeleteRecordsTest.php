<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Service;
use App\Models\User;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Models\WorkshopSettings;
use App\Support\ImageUpload;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class DeleteRecordsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('uploads');
        $s = WorkshopSettings::getSolo();
        $s->hours = collect(range(0, 6))->map(fn ($d) => ['day' => $d, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])->all();
        $s->save();
        $this->admin = User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@t.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']);
        $this->staff = User::create(['name' => 's', 'username' => 's', 'email' => 's@t.com', 'role' => 'staff', 'password' => 'Str0ng!Initial9']);
    }

    private function book(array $extra = []): Booking
    {
        $service = Service::first() ?? Service::create([
            'name_ar' => 'فحص', 'name_en' => 'Check', 'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 100, 'is_active' => true,
        ]);
        $res = $this->post('/api/bookings/', array_merge([
            'service' => $service->id, 'customer_name' => 'عميل', 'phone' => '01012345678',
            'car_type' => 'Kia', 'car_model' => 'Rio',
            'preferred_date' => Carbon::today()->addDay()->toDateString(), 'preferred_time' => '10:00',
        ], $extra), ['Accept' => 'application/json'])->assertCreated();

        return Booking::findOrFail($res->json('id'));
    }

    public function test_admin_deletes_a_booking_with_its_photos_but_not_a_converted_one(): void
    {
        $booking = $this->book([
            'photos' => [UploadedFile::fake()->image('a.jpg')],
            'photos_thumb' => [UploadedFile::fake()->image('a_t.jpg')],
        ]);
        $path = $booking->photos[0]->path;
        Storage::disk('uploads')->assertExists([$path, ImageUpload::thumbPath($path)]);

        // الموظف مش مسموح له
        $this->actingAs($this->staff)->deleteJson("/api/admin/bookings/{$booking->id}/")->assertForbidden();

        $this->actingAs($this->admin)->deleteJson("/api/admin/bookings/{$booking->id}/")->assertNoContent();
        $this->assertNull(Booking::find($booking->id));
        $this->assertDatabaseMissing('booking_photos', ['booking_id' => $booking->id]);
        Storage::disk('uploads')->assertMissing([$path, ImageUpload::thumbPath($path)]);
        $this->assertDatabaseHas('audit_logs', ['action' => 'delete', 'object_type' => 'booking', 'object_id' => $booking->id]);

        // اللي اتحوّل لأمر شغل مايتحذفش
        $other = $this->book(['preferred_time' => '11:00']);
        $this->actingAs($this->admin)->postJson("/api/admin/bookings/{$other->id}/convert/")->assertCreated();
        $this->actingAs($this->admin)->deleteJson("/api/admin/bookings/{$other->id}/")->assertStatus(400);
        $this->assertNotNull(Booking::find($other->id));
    }

    public function test_admin_deletes_only_an_empty_work_order_and_the_booking_comes_back(): void
    {
        $booking = $this->book(['photos' => [UploadedFile::fake()->image('a.jpg')]]);
        $wo = $this->actingAs($this->admin)->postJson("/api/admin/bookings/{$booking->id}/convert/")->assertCreated()->json();
        $order = WorkOrder::with('photos')->findOrFail($wo['id']);
        $photo = $order->photos[0]->path;
        Storage::disk('uploads')->assertExists($photo);

        // الموظف مش مسموح له
        $this->actingAs($this->staff)->deleteJson("/api/admin/work-orders/{$order->id}/")->assertForbidden();

        // عليه بند: مايتحذفش، والرسالة بتقول السبب
        $item = WorkOrderItem::create(['work_order_id' => $order->id, 'description' => 'تغيير زيت', 'quantity' => 1, 'unit_price' => 100]);
        $this->actingAs($this->admin)->deleteJson("/api/admin/work-orders/{$order->id}/", [], ['Accept-Language' => 'ar'])
            ->assertStatus(400)->assertJsonPath('detail', fn ($d) => str_contains($d, 'بنود شغل'));
        $item->delete();

        // اتبدأ فيه الشغل: مايتحذفش
        $order->update(['status' => WorkOrder::STATUS_IN_PROGRESS]);
        $this->actingAs($this->admin)->deleteJson("/api/admin/work-orders/{$order->id}/")->assertStatus(400);
        $order->update(['status' => WorkOrder::STATUS_CANCELLED]);

        // ملغي وفاضي: يتحذف، وصوره تتمسح، والحجز يرجع «مؤكد» وما يتمسحش ملف صورته
        $this->actingAs($this->admin)->deleteJson("/api/admin/work-orders/{$order->id}/")->assertNoContent();
        $this->assertNull(WorkOrder::find($order->id));
        $this->assertDatabaseMissing('work_order_photos', ['work_order_id' => $order->id]);
        Storage::disk('uploads')->assertMissing($photo);
        Storage::disk('uploads')->assertExists($booking->photos[0]->path);
        $this->assertSame('confirmed', $booking->fresh()->status);
        $this->assertDatabaseHas('audit_logs', ['action' => 'delete', 'object_type' => 'workorder', 'object_id' => $order->id]);

        // ويقدر يتحوّل تاني، والرقم الجديد مش بيتكرر
        $again = $this->actingAs($this->admin)->postJson("/api/admin/bookings/{$booking->id}/convert/")->assertCreated()->json();
        $this->assertNotSame($order->id, $again['id']);
    }

    public function test_new_work_order_number_never_collides_after_deleting_the_last_one(): void
    {
        $c = Customer::create(['name' => 'ع', 'phone' => '01011111111']);
        $first = WorkOrder::create(['customer_id' => $c->id, 'complaint' => 'x', 'status' => 'open']);
        $second = WorkOrder::create(['customer_id' => $c->id, 'complaint' => 'y', 'status' => 'open']);
        $this->actingAs($this->admin)->deleteJson("/api/admin/work-orders/{$second->id}/")->assertNoContent();
        $third = WorkOrder::create(['customer_id' => $c->id, 'complaint' => 'z', 'status' => 'open']);
        $fourth = WorkOrder::create(['customer_id' => $c->id, 'complaint' => 'w', 'status' => 'open']);
        $numbers = [$first->number, $third->number, $fourth->number];
        $this->assertSame($numbers, array_values(array_unique($numbers)));
    }
}
