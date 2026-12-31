<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Part;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** بيع مباشر: زبون خد قطعة من غير أمر شغل. */
class DirectSaleTest extends TestCase
{
    use RefreshDatabase;

    private Part $part;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Accept-Language', 'ar');
        config(['services.callmebot.apikey' => '', 'services.whatsapp.api_url' => '', 'services.whatsapp.token' => '']);
        $this->actingAs($this->user('admin'));
        $this->part = Part::create(['code' => 'F-1', 'name_ar' => 'فلتر زيت', 'cost_price' => 50, 'sale_price' => 80, 'stock_qty' => 10]);
    }

    private function user(string $role, array $extra = []): User
    {
        $u = new User(['name' => $role, 'username' => $role, 'email' => "{$role}@test.com", 'role' => $role, 'password' => 'Str0ng!Initial9']);
        $u->forceFill($extra)->save();

        return $u->fresh();
    }

    private function sell(array $data)
    {
        return $this->postJson('/api/admin/invoices/', $data);
    }

    public function test_walk_in_sale_takes_stock_records_payment_and_counts_in_reports(): void
    {
        $this->sell([
            'lines' => [['part' => $this->part->id, 'quantity' => 3], ['description' => 'توصيل', 'unit_price' => 20]],
            'discount' => 10, 'tax_rate' => 10, 'payment_method' => 'cash',
        ])->assertCreated()
            ->assertJsonPath('direct_sale', true)->assertJsonPath('work_order', null)
            ->assertJsonPath('customer_name', 'زبون نقدي')->assertJsonPath('status', 'paid')
            ->assertJsonPath('subtotal', '260.00')->assertJsonPath('total', '276.00')->assertJsonPath('balance', '0.00');

        $this->assertSame(7, $this->part->fresh()->stock_qty);
        $this->assertDatabaseHas('stock_movements', ['part_id' => $this->part->id, 'kind' => 'out', 'quantity' => 3, 'reason' => 'بيع مباشر INV-0001']);

        // تغيير سعر الشراء بعد البيع مبيغيرش ربح البيعة
        $this->part->fresh()->update(['cost_price' => 500]);
        $report = $this->getJson('/api/admin/accounting/report/')->assertOk()->json();
        $this->assertSame(['250.00', '150.00', '100.00', '276.00', '276.00'],
            [$report['revenue'], $report['parts_cost'], $report['net_profit'], $report['invoiced'], $report['collected']]);

        $stats = $this->getJson('/api/admin/workshop/stats/?days=30')->assertOk()->json();
        $this->assertSame(['250.00', '100.00', '0.00'], [$stats['revenue'], $stats['profit'], $stats['average_order']]);
        $this->assertSame(['name' => 'فلتر زيت', 'quantity' => 3, 'revenue' => '240.00'], $stats['top_parts'][0]);

        $this->getJson('/api/admin/workshop/summary/')->assertOk()->assertJsonPath('current.direct_sales', '250.00');

        // نفس «زبون نقدي» بيتستخدم كل مرة
        $this->sell(['lines' => [['part' => $this->part->id]]])->assertCreated();
        $this->assertSame(1, Customer::count());
    }

    public function test_failed_sale_leaves_nothing_behind(): void
    {
        $other = Part::create(['code' => 'F-2', 'name_ar' => 'بوجيه', 'sale_price' => 30, 'stock_qty' => 1]);

        $this->sell(['lines' => [['part' => $this->part->id, 'quantity' => 2], ['part' => $other->id, 'quantity' => 2]]])
            ->assertStatus(400)->assertJsonPath('quantity.0', 'بوجيه: الرصيد المتاح 1 فقط');
        // نفس القطعة في بندين بتتجمع على الرصيد
        $this->sell(['lines' => [['part' => $this->part->id, 'quantity' => 6], ['part' => $this->part->id, 'quantity' => 6]]])->assertStatus(400);
        $this->sell(['lines' => [['part' => $this->part->id]], 'discount' => 1000])->assertStatus(400)->assertJsonStructure(['discount']);
        $this->sell(['lines' => [['part' => $this->part->id, 'quantity' => 1.5]]])->assertStatus(400);
        $this->sell(['lines' => [['part' => $this->part->id, 'quantity' => -1]]])->assertStatus(400);
        $this->sell(['lines' => [['quantity' => 1]]])->assertStatus(400);
        $this->sell(['lines' => ['x']])->assertStatus(400);
        $this->sell(['lines' => []])->assertStatus(400);

        $this->assertSame(0, Invoice::count());
        $this->assertSame(0, Customer::count());
        $this->assertSame(10, $this->part->fresh()->stock_qty);
        $this->assertDatabaseCount('stock_movements', 0);
    }

    public function test_unpaid_sale_edit_and_void_return_stock(): void
    {
        $customer = Customer::create(['name' => 'أحمد', 'phone' => '01001234567']);
        $inv = $this->sell(['customer' => $customer->id, 'lines' => [['part' => $this->part->id, 'quantity' => 2]]])
            ->assertCreated()->assertJsonPath('status', 'sent')->assertJsonPath('balance', '160.00')->json();
        $url = "/api/admin/invoices/{$inv['id']}/";

        $this->getJson("/api/admin/customers/{$customer->id}/history/")->assertOk()
            ->assertJsonPath('totals.unpaid', '160.00')->assertJsonPath('totals.total_spent', '160.00')
            ->assertJsonPath('totals.invoices', 1)->assertJsonPath('sales.0.number', $inv['number']);

        // تعديل: رجوع مسودة، إضافة قطعة، وحذفها
        $this->patchJson($url, ['status' => 'draft'])->assertOk();
        $line = $this->postJson($url.'lines/', ['part' => $this->part->id, 'quantity' => 4])->assertCreated()->assertJsonPath('unit_price', '80.00')->json();
        $this->assertSame(4, $this->part->fresh()->stock_qty);
        $this->postJson($url.'lines/', ['part' => $this->part->id, 'quantity' => 5])->assertStatus(400);
        $this->deleteJson($url."lines/{$line['id']}/")->assertNoContent();
        $this->assertSame(8, $this->part->fresh()->stock_qty);

        // الإلغاء بيرجّع المخزن مرة واحدة، والفاتورة مبترجعش
        $this->patchJson($url, ['status' => 'void'])->assertOk();
        $this->patchJson($url, ['status' => 'void'])->assertOk();
        $this->assertSame(10, $this->part->fresh()->stock_qty);
        $this->patchJson($url, ['status' => 'sent'])->assertStatus(400);
        $this->getJson('/api/admin/accounting/report/')->assertJsonPath('revenue', '0.00');
        $this->getJson("/api/admin/customers/{$customer->id}/history/")->assertJsonPath('totals.unpaid', '0.00');
    }

    public function test_staff_with_invoices_only_can_sell(): void
    {
        $this->actingAs($this->user('staff', ['permissions' => ['invoices']]));
        $this->getJson('/api/admin/parts/')->assertOk();
        $this->postJson("/api/admin/parts/{$this->part->id}/adjust/", ['kind' => 'in', 'quantity' => 5])->assertStatus(403);
        $this->sell(['lines' => [['part' => $this->part->id]], 'payment_method' => 'cash'])->assertCreated();
    }
}
