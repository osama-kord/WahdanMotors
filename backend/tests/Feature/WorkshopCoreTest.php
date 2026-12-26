<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Part;
use App\Models\Service;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkshopSettings;
use App\Models\WorkOrder;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkshopCoreTest extends TestCase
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
            'name_ar' => 'تغيير زيت',
            'name_en' => 'Oil change',
            'description_ar' => '',
            'description_en' => '',
            'duration_minutes' => 30,
            'price' => 350,
            'is_active' => true,
            'sort_order' => 0,
        ]);
    }

    private function makeCustomerWithVehicle(array $vehicleAttrs = []): array
    {
        $customer = Customer::create(['name' => 'عميل ورشة', 'phone' => '01001234567']);
        $vehicle = Vehicle::create(array_merge([
            'customer_id' => $customer->id,
            'make' => 'Toyota',
            'model' => 'Corolla',
            'plate_number' => 'ABC123',
        ], $vehicleAttrs));

        return [$customer, $vehicle];
    }

    // ===== vehicles =====

    public function test_vehicle_crud_duplicate_plate_and_history(): void
    {
        $staff = $this->makeUser('staff', 'tech1');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();

        $this->actingAs($staff)
            ->getJson('/api/admin/vehicles/?customer='.$customer->id)
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.label', 'Toyota Corolla - ABC123');

        // لوحة مكررة من غير تأكيد بتترفض بنفس شكل الـ duplicate_vehicle
        $dup = $this->actingAs($staff)->postJson('/api/admin/vehicles/', [
            'customer' => $customer->id,
            'make' => 'Kia',
            'model' => 'Cerato',
            'plate_number' => 'abc 123',
        ]);
        $dup->assertStatus(400)
            ->assertJsonPath('duplicate_vehicle.id', $vehicle->id);

        $this->actingAs($staff)->postJson('/api/admin/vehicles/', [
            'customer' => $customer->id,
            'make' => 'Kia',
            'model' => 'Cerato',
            'plate_number' => 'abc 123',
            'confirm_duplicate' => true,
        ])->assertStatus(201);

        // فواصل صيانة بره النطاق بتترفض
        $this->actingAs($staff)->postJson('/api/admin/vehicles/', [
            'customer' => $customer->id,
            'make' => 'Hyundai',
            'model' => 'Elantra',
            'service_interval_months' => 99,
        ])->assertStatus(400)->assertJsonStructure(['service_interval_months']);

        $this->actingAs($staff)
            ->getJson('/api/admin/vehicles/'.$vehicle->id.'/history/')
            ->assertOk()
            ->assertJsonPath('vehicle.id', $vehicle->id)
            ->assertJsonPath('total_spent', '0.00');
    }

    // ===== parts & stock =====

    public function test_part_opening_stock_adjust_and_guards(): void
    {
        $staff = $this->makeUser('staff', 'tech2');

        $part = $this->actingAs($staff)->postJson('/api/admin/parts/', [
            'code' => 'OIL-5W30',
            'name_ar' => 'زيت محرك',
            'stock_qty' => 10,
            'cost_price' => 300,
            'sale_price' => 400,
            'reorder_level' => 3,
        ])->assertStatus(201)
            ->assertJsonPath('stock_qty', 10)
            ->assertJsonPath('code', 'OIL-5W30');

        $partId = $part->json('id');

        // الرصيد مايتعدلش من الـ PATCH
        $this->actingAs($staff)
            ->patchJson('/api/admin/parts/'.$partId.'/', ['stock_qty' => 99])
            ->assertStatus(400);

        // صرف أكتر من المتاح بيرفض
        $this->actingAs($staff)->postJson('/api/admin/parts/'.$partId.'/adjust/', [
            'kind' => 'out', 'quantity' => 50,
        ])->assertStatus(400);

        $this->actingAs($staff)->postJson('/api/admin/parts/'.$partId.'/adjust/', [
            'kind' => 'adjust', 'quantity' => 8,
        ])->assertOk()->assertJsonPath('part.stock_qty', 8);

        $this->actingAs($staff)
            ->getJson('/api/admin/parts/'.$partId.'/movements/')
            ->assertOk()
            ->assertJsonCount(2);

        // الحذف ممنوع وهي عليها حركات حقيقية، ومسموح بس للرصيد الافتتاحي
        $this->actingAs($staff)->deleteJson('/api/admin/parts/'.$partId.'/')->assertStatus(400);
    }

    // ===== work orders =====

    public function test_work_order_flow_items_parts_invoice(): void
    {
        $staff = $this->makeUser('staff', 'tech3');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();
        $part = Part::create([
            'code' => 'FLT-1', 'name_ar' => 'فلتر', 'cost_price' => 50,
            'sale_price' => 80, 'stock_qty' => 5, 'reorder_level' => 1,
        ]);

        $order = $this->actingAs($staff)->postJson('/api/admin/work-orders/', [
            'customer' => $customer->id,
            'vehicle' => $vehicle->id,
            'complaint' => 'تسريب زيت',
            'status' => 'in_progress',
        ]);
        // الحالة الافتتاحية لازم draft أو open
        $order->assertStatus(400)->assertJsonStructure(['status']);

        $order = $this->actingAs($staff)->postJson('/api/admin/work-orders/', [
            'customer' => $customer->id,
            'vehicle' => $vehicle->id,
            'complaint' => 'تسريب زيت',
        ])->assertStatus(201)
            ->assertJsonPath('number', 'WO-0001')
            ->assertJsonPath('allowed_next.0', 'in_progress');

        $orderId = $order->json('id');

        $this->actingAs($staff)->postJson('/api/admin/work-orders/'.$orderId.'/items/', [
            'description' => 'أجرة إصلاح',
            'quantity' => 2,
            'unit_price' => '150.00',
        ])->assertStatus(201)->assertJsonPath('total', '300.00');

        $this->actingAs($staff)->postJson('/api/admin/work-orders/'.$orderId.'/parts/', [
            'part' => $part->id,
            'quantity' => 2,
        ])->assertStatus(201)->assertJsonPath('total', '160.00');

        $this->actingAs($staff)->assertDatabaseHas('parts', ['id' => $part->id, 'stock_qty' => 3]);

        // صرف أكتر من الرصيد بيرفض
        $this->actingAs($staff)->postJson('/api/admin/work-orders/'.$orderId.'/parts/', [
            'part' => $part->id, 'quantity' => 99,
        ])->assertStatus(400);

        $invoice = $this->actingAs($staff)
            ->postJson('/api/admin/work-orders/'.$orderId.'/invoice/')
            ->assertStatus(201)
            ->assertJsonPath('number', 'INV-0001')
            ->assertJsonPath('subtotal', '460.00');

        // فاتورة تانية لنفس الأمر ممنوعة
        $this->actingAs($staff)
            ->postJson('/api/admin/work-orders/'.$orderId.'/invoice/')
            ->assertStatus(400);
    }

    public function test_work_order_status_transitions_and_cancellation_returns_parts(): void
    {
        $staff = $this->makeUser('staff', 'tech4');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();
        $part = Part::create([
            'code' => 'BLT-1', 'name_ar' => 'بوجيه', 'cost_price' => 20,
            'sale_price' => 30, 'stock_qty' => 4, 'reorder_level' => 1,
        ]);

        $order = WorkOrder::create([
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'complaint' => 'تفتفة',
        ]);
        $this->actingAs($staff)->postJson('/api/admin/work-orders/'.$order->id.'/parts/', [
            'part_id' => $part->id, 'quantity' => 1,
        ])->assertStatus(201);

        // انتقال ممنوع: open → delivered على طول
        $this->actingAs($staff)
            ->patchJson('/api/admin/work-orders/'.$order->id.'/', ['status' => 'delivered'])
            ->assertStatus(400)->assertJsonStructure(['status']);

        // الإلغاء بيرجع القطع للمخزن
        $this->actingAs($staff)
            ->patchJson('/api/admin/work-orders/'.$order->id.'/', ['status' => 'cancelled'])
            ->assertOk()->assertJsonPath('status', 'cancelled');
        $this->actingAs($staff)->assertDatabaseHas('parts', ['id' => $part->id, 'stock_qty' => 4]);
    }

    // ===== invoices =====

    public function test_invoice_payments_reversal_and_public_token(): void
    {
        $staff = $this->makeUser('staff', 'tech5');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();

        $invoice = $this->actingAs($staff)->postJson('/api/admin/invoices/', [
            'customer' => $customer->id,
            'vehicle' => $vehicle->id,
        ])->assertStatus(201)->assertJsonPath('status', 'draft');

        $invoiceId = $invoice->json('id');
        $token = $invoice->json('public_token');

        // اللينك العام بيخبي المسودة
        $this->getJson('/api/invoices/'.$token.'/')->assertStatus(404);

        $this->actingAs($staff)->postJson('/api/admin/invoices/'.$invoiceId.'/lines/', [
            'description' => 'شغل',
            'quantity' => 1,
            'unit_price' => '500.00',
        ])->assertStatus(201);

        // الدفع على مسودة ممنوع
        $this->actingAs($staff)->postJson('/api/admin/invoices/'.$invoiceId.'/pay/', [
            'amount' => '100.00', 'method' => 'cash',
        ])->assertStatus(400);

        $this->actingAs($staff)
            ->patchJson('/api/admin/invoices/'.$invoiceId.'/', ['status' => 'sent'])
            ->assertOk()->assertJsonPath('status', 'sent');

        $this->actingAs($staff)->postJson('/api/admin/invoices/'.$invoiceId.'/pay/', [
            'amount' => '200.00', 'method' => 'card',
        ])->assertOk()
            ->assertJsonPath('amount_paid', '200.00')
            ->assertJsonPath('balance', '300.00');

        $paymentId = $this->actingAs($staff)
            ->getJson('/api/admin/invoices/'.$invoiceId.'/')
            ->json('payments.0.id');

        $this->actingAs($staff)->postJson('/api/admin/invoices/'.$invoiceId.'/pay/', [
            'amount' => '300.00', 'method' => 'cash',
        ])->assertOk()->assertJsonPath('status', 'paid');

        // عكس الدفعة بترجعانه مرسلة، وعكسها تاني مرفوض
        $this->actingAs($staff)
            ->postJson('/api/admin/invoices/'.$invoiceId.'/payments/'.$paymentId.'/reverse/', ['note' => 'غلطة'])
            ->assertOk()
            ->assertJsonPath('amount_paid', '300.00')
            ->assertJsonPath('status', 'sent');

        $this->actingAs($staff)
            ->postJson('/api/admin/invoices/'.$invoiceId.'/payments/'.$paymentId.'/reverse/')
            ->assertStatus(400);

        // اللينك العام شغال بعد الإرسال
        $this->getJson('/api/invoices/'.$token.'/')
            ->assertOk()
            ->assertJsonPath('number', 'INV-0001')
            ->assertJsonPath('total', '500.00');
    }

    // ===== booking convert & attribution =====

    public function test_booking_convert_sources_and_attribution(): void
    {
        $staff = $this->makeUser('staff', 'tech6');
        $service = $this->makeService();
        $date = Carbon::today()->addDay()->toDateString();

        $booking = $this->postJson('/api/bookings/?utm_source=FB', [
            'service' => $service->id,
            'customer_name' => 'عميل حملة',
            'phone' => '01001234567',
            'car_type' => 'Toyota',
            'car_model' => 'Corolla',
            'plate_number' => 'CMP1',
            'notes' => 'صوت غريب',
            'preferred_date' => $date,
            'preferred_time' => '10:00',
            'source' => 'FB',
            'utm_campaign' => 'Summer_Sale',
        ])->assertStatus(201)
            ->assertJsonPath('source', 'fb')
            ->assertJsonPath('utm_campaign', 'summer_sale')
            ->assertJsonPath('vehicle_label', 'Toyota Corolla - CMP1');

        $bookingId = $booking->json('id');

        // الحجز اتربط بعميل وعربية في السجلات
        $this->assertDatabaseHas('bookings', ['id' => $bookingId, 'status' => 'pending']);
        $this->assertDatabaseHas('customers', ['phone' => '01001234567']);
        $this->assertDatabaseHas('vehicles', ['plate_number' => 'CMP1']);

        $converted = $this->actingAs($staff)
            ->postJson('/api/admin/bookings/'.$bookingId.'/convert/')
            ->assertStatus(201)
            ->assertJsonPath('status', 'open')
            ->assertJsonPath('booking', $bookingId);
        $this->assertStringContainsString('صوت غريب', $converted->json('complaint'));

        // التحويل التاني مرفوض، وتغيير حالة الحجز المحوّل مرفوض
        $this->actingAs($staff)
            ->postJson('/api/admin/bookings/'.$bookingId.'/convert/')
            ->assertStatus(400);

        $this->actingAs($staff)
            ->patchJson('/api/admin/bookings/'.$bookingId.'/', ['status' => 'pending'])
            ->assertStatus(400);

        $this->actingAs($staff)
            ->getJson('/api/admin/bookings/sources/')
            ->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('sources.0.source', 'fb')
            ->assertJsonPath('sources.0.count', 1);
    }

    // ===== customers: duplicate / history / delete guard =====

    public function test_customer_duplicate_history_and_protected_delete(): void
    {
        $staff = $this->makeUser('staff', 'tech7');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();

        $dup = $this->actingAs($staff)->postJson('/api/admin/customers/', [
            'name' => 'نسخة تانية',
            'phone' => '01001234567',
        ]);
        $dup->assertStatus(400)
            ->assertJsonPath('duplicate_customer.id', $customer->id);

        $this->actingAs($staff)->postJson('/api/admin/customers/', [
            'name' => 'نسخة تانية',
            'phone' => '01001234567',
            'confirm_duplicate' => true,
        ])->assertStatus(201);

        // أمر شغل على العميل بيحميه من الحذف
        $order = WorkOrder::create([
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'complaint' => 'فحص',
        ]);
        $this->actingAs($staff)->deleteJson('/api/admin/customers/'.$customer->id.'/')
            ->assertStatus(400)->assertJsonStructure(['detail']);

        $this->actingAs($staff)
            ->getJson('/api/admin/customers/'.$customer->id.'/history/')
            ->assertOk()
            ->assertJsonPath('totals.open_work_orders', 1)
            ->assertJsonPath('vehicles.0.work_orders.0.number', $order->number);
    }

    // ===== settings / addons / stats / campaigns =====

    public function test_workshop_settings_validation(): void
    {
        $admin = $this->makeUser('admin', 'boss1');
        $staff = $this->makeUser('staff', 'tech8');

        $this->actingAs($staff)->getJson('/api/admin/workshop/settings/')->assertStatus(403);

        $this->actingAs($admin)
            ->getJson('/api/admin/workshop/settings/')
            ->assertOk()
            ->assertJsonStructure(['daily_capacity', 'max_per_slot', 'slot_minutes', 'hours']);

        $this->actingAs($admin)->patchJson('/api/admin/workshop/settings/', [
            'slot_minutes' => 999,
        ])->assertStatus(400)->assertJsonStructure(['slot_minutes']);

        $hours = collect(range(0, 6))
            ->map(fn ($day) => ['day' => $day, 'closed' => $day === 4, 'open' => '09:00', 'close' => '17:00'])
            ->all();
        $this->actingAs($admin)->patchJson('/api/admin/workshop/settings/', [
            'slot_minutes' => 30,
            'hours' => $hours,
        ])->assertOk()
            ->assertJsonPath('slot_minutes', 30)
            ->assertJsonPath('hours.4.closed', true);

        // مدة ميعاد أطول من يوم العمل كله مرفوضة (اليوم هنا 09:00–12:00 = 180 دقيقة)
        $shortHours = collect(range(0, 6))
            ->map(fn ($day) => ['day' => $day, 'closed' => false, 'open' => '09:00', 'close' => '12:00'])
            ->all();
        $this->actingAs($admin)->patchJson('/api/admin/workshop/settings/', [
            'hours' => $shortHours,
        ])->assertOk();

        $this->actingAs($admin)->patchJson('/api/admin/workshop/settings/', [
            'slot_minutes' => 240,
        ])->assertStatus(400)->assertJsonStructure(['slot_minutes']);
    }

    public function test_addons_toggle_and_campaigns_gate(): void
    {
        $admin = $this->makeUser('admin', 'boss2');
        $staff = $this->makeUser('staff', 'tech9');

        $this->actingAs($staff)
            ->getJson('/api/admin/addons/')
            ->assertOk()
            ->assertJsonPath('addons.campaigns', false)
            ->assertJsonStructure(['catalog']);

        // الحملات مقفولة = 403 برسالة واضحة
        $this->actingAs($admin)->getJson('/api/admin/campaigns/')
            ->assertStatus(403)
            ->assertJsonPath('code', 'feature_off')
            ->assertJsonPath('addon', 'campaigns');

        $this->actingAs($staff)->patchJson('/api/admin/addons/', [
            'addons' => ['campaigns' => true],
        ])->assertStatus(403);

        $this->actingAs($admin)->patchJson('/api/admin/addons/', [
            'addons' => ['campaigns' => true],
        ])->assertOk()->assertJsonPath('addons.campaigns', true);

        $this->actingAs($admin)->patchJson('/api/admin/addons/', [
            'addons' => ['unknown_addon' => true],
        ])->assertStatus(400);

        $this->actingAs($admin)->getJson('/api/admin/campaigns/')
            ->assertOk()
            ->assertJsonPath('total.bookings', 0)
            ->assertJsonPath('walk_in.work_orders', 0);
    }

    public function test_stats_admin_sees_analytics_staff_does_not(): void
    {
        $admin = $this->makeUser('admin', 'boss3');
        $staff = $this->makeUser('staff', 'tech10');
        [$customer, $vehicle] = $this->makeCustomerWithVehicle();

        $order = WorkOrder::create([
            'customer_id' => $customer->id,
            'vehicle_id' => $vehicle->id,
            'complaint' => 'شغل مكتمل',
            'status' => 'done',
        ]);
        \App\Models\WorkOrderItem::create([
            'work_order_id' => $order->id,
            'description' => 'أجرة',
            'quantity' => 1,
            'unit_price' => '700.00',
        ]);

        $this->actingAs($staff)->getJson('/api/admin/workshop/stats/?days=30')->assertStatus(403);
        $staff->forceFill(['permissions' => ['reports']])->save();
        $this->actingAs($staff)->getJson('/api/admin/workshop/stats/?days=30')
            ->assertOk()
            // «مفتوح» في الأصل = كل حاجة عدا المسلّم والملغي، فـ done لسه مفتوح
            ->assertJsonPath('open_work_orders', 1);

        $this->actingAs($admin)->getJson('/api/admin/workshop/stats/?days=30')
            ->assertOk()
            ->assertJsonPath('closed_orders', 1)
            ->assertJsonPath('revenue', '700.00')
            ->assertJsonPath('labor_revenue', '700.00');
    }
}
