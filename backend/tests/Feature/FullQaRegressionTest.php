<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Inspection;
use App\Models\Service;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** عيوب طلعت من الاختبار الشامل للسيستم. */
class FullQaRegressionTest extends TestCase
{
    use RefreshDatabase;

    private Customer $customer;

    private Vehicle $car;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Accept-Language', 'ar');
        $this->actingAs(User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@test.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']));
        $this->customer = Customer::create(['name' => 'أحمد', 'phone' => '01012345678']);
        $this->car = Vehicle::create(['customer_id' => $this->customer->id, 'make' => 'Kia', 'model' => 'Cerato']);
    }

    private function order(): WorkOrder
    {
        return WorkOrder::create(['customer_id' => $this->customer->id, 'vehicle_id' => $this->car->id, 'status' => 'open']);
    }

    public function test_totals_can_never_go_negative(): void
    {
        $order = $this->order();
        foreach ([0, -5] as $qty) {
            $this->postJson("/api/admin/work-orders/{$order->id}/items/", ['description' => 'x', 'quantity' => $qty, 'unit_price' => 100])
                ->assertStatus(400)->assertJsonPath('quantity.0', 'حقل الكمية لازم يكون أكبر من 0');
        }
        $invoice = $this->postJson('/api/admin/invoices/', ['customer' => $this->customer->id])->json('id');
        $this->postJson("/api/admin/invoices/{$invoice}/lines/", ['description' => 'x', 'quantity' => -2, 'unit_price' => 100])->assertStatus(400);
        $this->postJson("/api/admin/invoices/{$invoice}/lines/", ['description' => 'x', 'unit_price' => 100])->assertCreated();
        $this->patchJson("/api/admin/invoices/{$invoice}/", ['discount' => 500])->assertStatus(400)->assertJsonPath('discount.0', 'الخصم أكبر من إجمالي الفاتورة');
        $this->patchJson("/api/admin/invoices/{$invoice}/", ['tax_rate' => 900])->assertStatus(400);
        $this->patchJson("/api/admin/invoices/{$invoice}/", ['discount' => 100])->assertOk()->assertJsonPath('total', '0.00');
        $this->postJson('/api/admin/services/', ['name_ar' => 'x', 'price' => -5])->assertStatus(400);
    }

    public function test_order_shows_its_invoice_and_can_be_invoiced_again_after_void(): void
    {
        $order = $this->order();
        $this->postJson("/api/admin/work-orders/{$order->id}/items/", ['description' => 'زيت', 'unit_price' => 100])->assertCreated();
        $first = $this->postJson("/api/admin/work-orders/{$order->id}/invoice/")->assertCreated()->json();
        $this->postJson("/api/admin/work-orders/{$order->id}/items/", ['description' => 'فلتر', 'unit_price' => 50])->assertCreated();
        // الشاشة بتقارن الرقمين وتنبّه
        $this->getJson("/api/admin/work-orders/{$order->id}/")->assertJsonPath('total', '150.00')->assertJsonPath('invoice.total', '100.00');
        $this->postJson("/api/admin/work-orders/{$order->id}/invoice/")->assertStatus(400);

        $this->patchJson("/api/admin/invoices/{$first['id']}/", ['status' => 'void'])->assertOk();
        $this->getJson("/api/admin/work-orders/{$order->id}/")->assertJsonPath('invoice', null);
        $this->postJson("/api/admin/work-orders/{$order->id}/invoice/")->assertCreated()->assertJsonPath('total', '150.00');
    }

    public function test_cleared_fields_and_linked_car_do_not_crash(): void
    {
        $service = Service::create(['name_ar' => 'زيت', 'duration_minutes' => 30, 'price' => 100]);
        $this->patchJson("/api/admin/services/{$service->id}/", ['duration_minutes' => '', 'sort_order' => '', 'price' => ''])
            ->assertOk()->assertJsonPath('duration_minutes', 60)->assertJsonPath('price', null);

        Inspection::create(['vehicle_id' => $this->car->id, 'customer_id' => $this->customer->id, 'stage' => 'diagnosis']);
        $this->deleteJson("/api/admin/vehicles/{$this->car->id}/")->assertStatus(400)->assertJsonStructure(['detail']);
    }

    public function test_walk_in_customer_is_not_counted_as_new(): void
    {
        Customer::create(['name' => 'زبون نقدي', 'phone' => '']);
        $this->getJson('/api/admin/workshop/summary/')->assertOk()->assertJsonPath('current.new_customers', 1);
    }

    public function test_a_write_waits_its_turn_before_reading_the_record(): void
    {
        // الدور لازم يتساب بعد كل طلب، حتى اللي رجع بخطأ
        $this->postJson('/api/admin/customers/', [])->assertStatus(400);
        $file = fopen(storage_path('framework/write.lock'), 'c');
        $this->assertTrue(flock($file, LOCK_EX | LOCK_NB));
        fclose($file);

        $this->assertSame(\App\Http\Middleware\OneWriteAtATime::class, app('router')->getMiddlewareGroups()['web'][0]);
    }
}
