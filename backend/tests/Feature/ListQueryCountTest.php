<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Invoice;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Models\WorkshopSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * The admin lists must not run extra queries per row (N+1): the number of queries
 * has to stay the same whether the workshop has 2 or 12 orders.
 */
class ListQueryCountTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private int $seq = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->admin = User::create(['name' => 'boss', 'username' => 'boss', 'email' => 'boss@test.com',
            'role' => 'admin', 'password' => 'Str0ng!Initial9']);
        $s = WorkshopSettings::getSolo();
        foreach (['quotations', 'inspections', 'technicians', 'accounting', 'warranty'] as $k) {
            $s->{'addon_'.$k} = true;
        }
        $s->save();
    }

    private function addOrders(int $n): void
    {
        for ($i = 0; $i < $n; $i++) {
            $this->seq++;
            $c = Customer::create(['name' => 'عميل '.$this->seq, 'phone' => '0100123'.str_pad((string) $this->seq, 4, '0', STR_PAD_LEFT)]);
            $v = Vehicle::create(['customer_id' => $c->id, 'make' => 'Kia', 'model' => 'Rio', 'plate_number' => 'Q'.$this->seq, 'vehicle_type' => 'passenger']);
            $wo = WorkOrder::create(['customer_id' => $c->id, 'vehicle_id' => $v->id, 'status' => 'open']);
            WorkOrderItem::create(['work_order_id' => $wo->id, 'description' => 'كشف', 'quantity' => 1, 'unit_price' => 100]);
            WorkOrderItem::create(['work_order_id' => $wo->id, 'description' => 'زيت', 'quantity' => 1, 'unit_price' => 50]);
            $inv = Invoice::create(['work_order_id' => $wo->id, 'customer_id' => $c->id, 'vehicle_id' => $v->id]);
            $inv->lines()->create(['description' => 'كشف', 'quantity' => 1, 'unit_price' => 100]);
        }
    }

    private function queriesFor(string $url): int
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $this->actingAs($this->admin)->getJson($url)->assertOk();
        $count = count(DB::getQueryLog());
        DB::disableQueryLog();

        return $count;
    }

    public function test_list_endpoints_do_not_query_per_row(): void
    {
        $urls = ['/api/admin/work-orders/', '/api/admin/customers/', '/api/admin/invoices/'];

        $this->addOrders(2);
        $small = array_map(fn ($u) => $this->queriesFor($u), $urls);

        $this->addOrders(10);
        $large = array_map(fn ($u) => $this->queriesFor($u), $urls);

        $this->assertSame($small, $large, 'Query count grew with the number of rows: '.json_encode(array_combine($urls, $large)));
    }

    public function test_work_order_list_totals_match_detail(): void
    {
        $this->addOrders(1);
        $wo = WorkOrder::first();
        $list = $this->actingAs($this->admin)->getJson('/api/admin/work-orders/')->assertOk()->json()[0];
        $detail = $this->actingAs($this->admin)->getJson("/api/admin/work-orders/{$wo->id}/")->assertOk()->json();

        foreach (['labor_total', 'parts_total', 'subtotal', 'tax_amount', 'total', 'invoice_count', 'items', 'tasks'] as $key) {
            $this->assertEquals($detail[$key], $list[$key], $key);
        }
        $this->assertSame('150.00', $list['total']);
        $this->assertSame(1, $list['invoice_count']);
        // The plate travels on its own so the UI can draw it as a number plate.
        $this->assertSame($wo->vehicle->plate_number, $list['vehicle_plate']);
        $this->assertSame($list['vehicle_plate'], $detail['vehicle_plate']);
    }
}
