<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Part;
use App\Models\User;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Models\WorkshopSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** الإضافات: المقايسات، الفحص، الفنيين والمهام، الحسابات والمشتريات، الضمان. */
class AddonsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    private User $staff;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Accept-Language', 'ar');
        $this->admin = $this->makeUser('admin', 'boss');
        $this->staff = $this->makeUser('staff', 'clerk');
    }

    private function makeUser(string $role, string $username): User
    {
        return User::create(['name' => $username, 'username' => $username, 'email' => $username.'@test.com',
            'role' => $role, 'password' => 'Str0ng!Initial9']);
    }

    private function enable(string ...$keys): void
    {
        $s = WorkshopSettings::getSolo();
        foreach ($keys as $k) {
            $s->{'addon_'.$k} = true;
        }
        $s->save();
    }

    private function customerWithVehicle(): array
    {
        $c = Customer::create(['name' => 'عميل', 'phone' => '01001234567']);
        $v = Vehicle::create(['customer_id' => $c->id, 'make' => 'Kia', 'model' => 'Cerato', 'plate_number' => 'XYZ1', 'vehicle_type' => 'passenger']);

        return [$c, $v];
    }

    private function part(int $stock = 10): Part
    {
        return Part::create(['code' => 'P'.random_int(100, 99999), 'name_ar' => 'فلتر زيت', 'cost_price' => 50,
            'sale_price' => 80, 'stock_qty' => $stock, 'warranty_days' => 30]);
    }

    private function workOrder(Customer $c, Vehicle $v, string $status = 'open'): WorkOrder
    {
        return WorkOrder::create(['customer_id' => $c->id, 'vehicle_id' => $v->id, 'status' => $status]);
    }

    // ===== البوابة =====

    public function test_off_addon_blocks_writes_but_allows_reads(): void
    {
        $this->actingAs($this->admin)->getJson('/api/admin/quotations/')->assertOk();
        $this->actingAs($this->admin)->postJson('/api/admin/quotations/', [])
            ->assertStatus(403)->assertJsonPath('code', 'feature_off')->assertJsonPath('addon', 'quotations');
        $this->actingAs($this->admin)->postJson('/api/admin/technicians/', ['name' => 'x'])->assertStatus(403);
        $this->actingAs($this->admin)->postJson('/api/admin/expenses/', [])->assertStatus(403);
    }

    // ===== المقايسات =====

    public function test_quotation_full_flow_send_decide_apply_and_revise(): void
    {
        $this->enable('quotations');
        [$c, $v] = $this->customerWithVehicle();
        $wo = $this->workOrder($c, $v);
        $part = $this->part(5);

        $q = $this->actingAs($this->staff)->postJson('/api/admin/quotations/', ['work_order' => $wo->id])
            ->assertCreated()->assertJsonPath('customer', $c->id)->assertJsonPath('vehicle', $v->id)->json();
        // مقايسة تانية على نفس أمر الشغل مرفوضة
        $this->actingAs($this->staff)->postJson('/api/admin/quotations/', ['work_order' => $wo->id])
            ->assertStatus(400)->assertJsonStructure(['work_order']);

        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/send/")->assertStatus(400);
        $labor = $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/",
            ['kind' => 'labor', 'description' => 'تغيير زيت', 'quantity' => 1, 'unit_price' => 150])->assertCreated()->json();
        $partLine = $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/",
            ['kind' => 'part', 'part' => $part->id, 'quantity' => 2])->assertCreated()
            ->assertJsonPath('unit_price', '80.00')->assertJsonPath('description', 'فلتر زيت')->json();
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/",
            ['kind' => 'part', 'part' => $part->id, 'quantity' => 1.5])->assertStatus(400);

        // أمر الشغل عليه مقايسة: مفيش بنود من برّه
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/items/",
            ['description' => 'x', 'unit_price' => 10])->assertStatus(400);

        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/send/")
            ->assertOk()->assertJsonPath('status', 'sent')->assertJsonPath('total', '310.00');
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/",
            ['description' => 'y'])->assertStatus(400);

        // صور المشكلة بتظهر للعميل في اللينك، وصور «بعد التصليح» لأ
        \App\Models\WorkOrderPhoto::create(['work_order_id' => $wo->id, 'stage' => 'before', 'path' => 'work-orders/leak.webp', 'caption' => 'تسريب']);
        \App\Models\WorkOrderPhoto::create(['work_order_id' => $wo->id, 'stage' => 'after', 'path' => 'work-orders/done.webp']);
        $this->getJson("/api/quotations/{$q['public_token']}/")->assertOk()
            ->assertJsonCount(1, 'photos')
            ->assertJsonPath('photos.0.url', '/uploads/work-orders/leak.webp')
            ->assertJsonPath('photos.0.caption', 'تسريب');

        // العميل بيوافق من اللينك على الأجرة
        $this->getJson("/api/quotations/{$q['public_token']}/")->assertOk()->assertJsonPath('can_decide', true);
        $this->postJson("/api/quotations/{$q['public_token']}/decide/",
            ['decisions' => [['line' => $labor['id'], 'decision' => 'approved']]])
            ->assertOk()->assertJsonPath('status', 'sent');
        // القرار المتسجل مايتغيرش من اللينك
        $this->postJson("/api/quotations/{$q['public_token']}/decide/",
            ['decisions' => [['line' => $labor['id'], 'decision' => 'rejected']]])->assertStatus(400);
        // الموظف بيسجل موافقة القطعة بالتليفون
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/{$partLine['id']}/decision/",
            ['decision' => 'approved'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/{$partLine['id']}/decision/",
            ['decision' => 'approved', 'channel' => 'phone'])->assertOk()
            ->assertJsonPath('status', 'approved')->assertJsonPath('approved_total', '310.00');

        $applied = $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/apply/")
            ->assertOk()->assertJsonPath('work_order_created', false)->assertJsonPath('unapplied_approved', 0)->json();
        $this->assertTrue($applied['lines'][0]['consumed']);
        $this->assertSame(3, $part->fresh()->stock_qty);
        $woData = $this->actingAs($this->staff)->getJson("/api/admin/work-orders/{$wo->id}/")->assertOk()->json();
        $this->assertSame('310.00', $woData['total']);
        $this->assertSame($q['id'], $woData['quotation']['id']);
        $this->assertSame($labor['id'], $woData['items'][0]['quotation_line']);

        // نسخة جديدة: البنود المنفّذة بتتنقل مقفولة
        $new = $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/revise/")
            ->assertCreated()->assertJsonPath('version', 2)->assertJsonPath('status', 'draft')->json();
        $this->assertTrue($new['lines'][0]['consumed']);
        $this->actingAs($this->staff)->getJson("/api/admin/quotations/{$q['id']}/")->assertJsonPath('status', 'superseded');
        $this->getJson("/api/quotations/{$q['public_token']}/")->assertOk()->assertJsonPath('superseded', true);
        // البند المنفّذ مقفول حتى في النسخة الجديدة
        $this->actingAs($this->staff)->deleteJson("/api/admin/quotations/{$new['id']}/lines/{$new['lines'][0]['id']}/")->assertStatus(400);

        // الفاتورة من أمر الشغل بتتربط بالمقايسة الحالية
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/invoice/")
            ->assertCreated()->assertJsonPath('quotation', $new['id'])->assertJsonPath('quotation_label', $new['label']);
    }

    public function test_quotation_without_work_order_creates_one_on_apply_and_checks_stock(): void
    {
        $this->enable('quotations');
        [$c, $v] = $this->customerWithVehicle();
        $part = $this->part(1);
        $q = $this->actingAs($this->staff)->postJson('/api/admin/quotations/', ['customer' => $c->id, 'vehicle' => $v->id])
            ->assertCreated()->json();
        $line = $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/",
            ['kind' => 'part', 'part' => $part->id, 'quantity' => 3])->json();
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/send/")->assertOk();
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/lines/{$line['id']}/decision/",
            ['decision' => 'approved', 'channel' => 'in_person'])->assertOk();
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/apply/")->assertStatus(400);
        $this->assertSame(0, WorkOrder::count());
        $part->update(['stock_qty' => 5]);
        $this->actingAs($this->staff)->postJson("/api/admin/quotations/{$q['id']}/apply/")
            ->assertOk()->assertJsonPath('work_order_created', true);
        $this->assertSame(1, WorkOrder::count());
        $this->assertSame(2, $part->fresh()->stock_qty);
        // الحذف للمدير بس، والمرسلة ماتتحذفش
        $this->actingAs($this->staff)->deleteJson("/api/admin/quotations/{$q['id']}/")->assertStatus(403);
        $this->actingAs($this->admin)->deleteJson("/api/admin/quotations/{$q['id']}/")->assertStatus(400);
    }

    // ===== الفحص =====

    public function test_inspection_flow_with_default_templates_photos_and_public_report(): void
    {
        $this->enable('inspections');
        Storage::fake('uploads');
        [$c, $v] = $this->customerWithVehicle();
        $ins = $this->actingAs($this->staff)->postJson('/api/admin/inspections/', ['vehicle' => $v->id])
            ->assertCreated()->assertJsonPath('customer', $c->id)->json();
        $this->assertNotEmpty($ins['items']);
        $this->assertSame(count($ins['items']), $ins['counts']['unchecked']);
        $item = $ins['items'][0];

        $this->actingAs($this->staff)->patchJson("/api/admin/inspections/{$ins['id']}/items/{$item['id']}/",
            ['condition' => 'repair'])->assertStatus(400);
        $this->actingAs($this->staff)->patchJson("/api/admin/inspections/{$ins['id']}/items/{$item['id']}/",
            ['condition' => 'repair', 'severity' => 'high', 'notes' => 'تآكل'])->assertOk()->assertJsonPath('severity_label', 'عالية');

        $photo = $this->actingAs($this->staff)->post("/api/admin/inspections/{$ins['id']}/photos/",
            ['image' => UploadedFile::fake()->image('a.jpg'), 'item' => $item['id']], ['Accept' => 'application/json'])
            ->assertCreated()->json();
        $this->assertStringStartsWith('/uploads/inspections/', $photo['url']);

        $this->actingAs($this->staff)->postJson("/api/admin/inspections/{$ins['id']}/complete/")->assertStatus(400);
        foreach (array_slice($ins['items'], 1) as $it) {
            $this->actingAs($this->staff)->patchJson("/api/admin/inspections/{$ins['id']}/items/{$it['id']}/", ['condition' => 'ok'])->assertOk();
        }
        $this->getJson("/api/inspections/{$ins['public_token']}/")->assertNotFound();
        $this->actingAs($this->staff)->postJson("/api/admin/inspections/{$ins['id']}/share/")->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/inspections/{$ins['id']}/complete/")
            ->assertOk()->assertJsonPath('status', 'completed')->assertJsonPath('counts.repair', 1);
        $this->actingAs($this->staff)->patchJson("/api/admin/inspections/{$ins['id']}/", ['summary' => 'x'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/inspections/{$ins['id']}/share/")->assertOk();
        $report = $this->getJson("/api/inspections/{$ins['public_token']}/")->assertOk()->json();
        $this->assertSame(1, $report['counts']['repair']);
        $this->assertNotEmpty($report['groups'][0]['items'][0]['photos']);

        $this->actingAs($this->staff)->postJson("/api/admin/inspections/{$ins['id']}/reopen/")->assertStatus(403);
        $this->actingAs($this->admin)->postJson("/api/admin/inspections/{$ins['id']}/reopen/")->assertOk()->assertJsonPath('shared_at', null);
        $this->getJson("/api/inspections/{$ins['public_token']}/")->assertNotFound();
    }

    // ===== الفنيين والمهام =====

    public function test_tasks_and_quality_review_gate_delivery(): void
    {
        $this->enable('technicians');
        [$c, $v] = $this->customerWithVehicle();
        $wo = $this->workOrder($c, $v, 'in_progress');

        $this->actingAs($this->staff)->postJson('/api/admin/technicians/', ['name' => 'أحمد'])->assertStatus(403);
        $tech = $this->actingAs($this->admin)->postJson('/api/admin/technicians/', ['name' => 'أحمد', 'specialty' => 'mechanic'])
            ->assertCreated()->json();
        $this->actingAs($this->admin)->postJson('/api/admin/technicians/', ['name' => 'أحمد'])->assertStatus(400);
        $off = $this->actingAs($this->admin)->postJson('/api/admin/technicians/', ['name' => 'محمود', 'status' => 'on_leave'])->json();

        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/tasks/",
            ['title' => 'فك', 'assignees' => [$off['id']]])->assertStatus(400);
        $task = $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/tasks/",
            ['title' => 'تغيير تيل', 'assignees' => [$tech['id']], 'due_at' => now()->subHour()->toIso8601String()])
            ->assertCreated()->assertJsonPath('responsible', $tech['id'])->assertJsonPath('is_overdue', true)->json();

        $this->actingAs($this->staff)->getJson('/api/admin/tasks/?overdue=1')->assertOk()->assertJsonCount(1);
        $this->actingAs($this->staff)->getJson("/api/admin/work-orders/{$wo->id}/")->assertJsonPath('tasks.open', 1);

        // مهام مفتوحة بتمنع «تم العمل» ومراجعة الجودة
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$wo->id}/", ['status' => 'done'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/quality/", ['result' => 'pass'])->assertStatus(400);

        $this->actingAs($this->staff)->postJson("/api/admin/tasks/{$task['id']}/status/", ['status' => 'done'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/tasks/{$task['id']}/status/", ['status' => 'in_progress'])->assertOk();
        $this->actingAs($this->staff)->postJson("/api/admin/tasks/{$task['id']}/status/", ['status' => 'done'])
            ->assertOk()->assertJsonPath('status', 'done');
        $this->actingAs($this->staff)->postJson("/api/admin/tasks/{$task['id']}/status/", ['status' => 'in_progress'])->assertStatus(403);

        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$wo->id}/", ['status' => 'done'])->assertOk();
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$wo->id}/", ['status' => 'delivered'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/quality/", ['result' => 'fail'])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/quality/", ['result' => 'pass'])->assertCreated();
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$wo->id}/", ['status' => 'delivered'])->assertOk();

        $prod = $this->actingAs($this->admin)->getJson('/api/admin/technicians/productivity/')->assertOk()->json();
        $this->assertSame(1, $prod['technicians'][0]['tasks_done']);
        $this->actingAs($this->admin)->deleteJson("/api/admin/technicians/{$tech['id']}/")->assertStatus(400);

        // اختيار فني من السجل بيكتب اسمه
        $wo2 = $this->actingAs($this->staff)->postJson('/api/admin/work-orders/', ['customer' => $c->id, 'technician_ref' => $tech['id']])
            ->assertCreated()->assertJsonPath('technician', 'أحمد')->assertJsonPath('technician_name', 'أحمد');
    }

    // ===== الحسابات =====

    public function test_purchase_receive_pay_return_and_financial_report(): void
    {
        $this->enable('accounting');
        $part = $this->part(10); // cost 50
        $sup = $this->actingAs($this->admin)->postJson('/api/admin/suppliers/', ['name' => 'مورد'])->assertCreated()->json();
        $this->actingAs($this->staff)->getJson('/api/admin/suppliers/')->assertStatus(403);

        $p = $this->actingAs($this->admin)->postJson('/api/admin/purchases/', ['supplier' => $sup['id'], 'lines' => []])->assertStatus(400);
        $p = $this->actingAs($this->admin)->postJson('/api/admin/purchases/', ['supplier' => $sup['id'],
            'lines' => [['part' => $part->id, 'quantity' => 10, 'unit_cost' => 70]]])
            ->assertCreated()->assertJsonPath('total', '700.00')->assertJsonPath('balance', '0.00')->json();

        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/pay/")->assertStatus(400);
        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/receive/")
            ->assertOk()->assertJsonPath('status', 'received')->assertJsonPath('balance', '700.00');
        $part->refresh();
        $this->assertSame(20, $part->stock_qty);
        $this->assertSame('60.00', $part->cost_price); // متوسط مرجّح
        $this->actingAs($this->admin)->patchJson("/api/admin/purchases/{$p['id']}/", ['notes' => 'x'])->assertStatus(400);

        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/pay/", ['amount' => 800])->assertStatus(400);
        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/pay/", ['amount' => 200, 'method' => 'cash'])
            ->assertOk()->assertJsonPath('balance', '500.00');
        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/return/", ['line' => $p['lines'][0]['id'], 'quantity' => 11])->assertStatus(400);
        $this->actingAs($this->admin)->postJson("/api/admin/purchases/{$p['id']}/return/", ['line' => $p['lines'][0]['id'], 'quantity' => 2])
            ->assertOk()->assertJsonPath('balance', '360.00')->assertJsonPath('lines.0.returned_qty', 2);
        $this->assertSame(18, $part->fresh()->stock_qty);
        $this->actingAs($this->admin)->getJson("/api/admin/suppliers/{$sup['id']}/")->assertJsonPath('balance', '360.00');

        // مصروفات: الموظف اللي مالوش صلاحية الحسابات ميقراش
        $cat = $this->actingAs($this->admin)->postJson('/api/admin/expense-categories/', ['name' => 'كهرباء'])->assertCreated()->json();
        $this->actingAs($this->admin)->postJson('/api/admin/expense-categories/', ['name' => 'كهرباء'])->assertStatus(400);
        $this->actingAs($this->admin)->postJson('/api/admin/expenses/', ['category' => $cat['id'], 'amount' => 0])->assertStatus(400);
        $this->actingAs($this->admin)->postJson('/api/admin/expenses/', ['category' => $cat['id'], 'amount' => 120])->assertCreated();
        $this->actingAs($this->staff)->getJson('/api/admin/expenses/')->assertStatus(403);
        $this->actingAs($this->admin)->deleteJson("/api/admin/expense-categories/{$cat['id']}/")->assertStatus(400);

        $report = $this->actingAs($this->admin)->getJson('/api/admin/accounting/report/')->assertOk()->json();
        $this->assertSame('120.00', $report['expenses_total']);
        $this->assertSame('700.00', $report['purchases_received']);
        $this->assertSame('200.00', $report['supplier_payments']);
        $this->assertSame('360.00', $report['supplier_balance_owed']);
        $this->assertSame('-320.00', $report['cash_net']);
        $this->actingAs($this->admin)->getJson('/api/admin/accounting/report/?month=2026-13')->assertStatus(400);
    }

    public function test_work_order_profit(): void
    {
        $this->enable('accounting');
        [$c, $v] = $this->customerWithVehicle();
        $wo = $this->workOrder($c, $v, 'in_progress');
        $part = $this->part(5);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/items/", ['description' => 'أجرة', 'unit_price' => 200])->assertCreated();
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$wo->id}/parts/", ['part' => $part->id, 'quantity' => 2])->assertCreated();
        $cat = $this->actingAs($this->admin)->postJson('/api/admin/expense-categories/', ['name' => 'نقل'])->json();
        $this->actingAs($this->admin)->postJson('/api/admin/expenses/', ['category' => $cat['id'], 'amount' => 30, 'work_order' => $wo->id])->assertCreated();
        $this->actingAs($this->admin)->getJson("/api/admin/work-orders/{$wo->id}/profit/")
            ->assertOk()->assertJsonPath('revenue', '360.00')->assertJsonPath('parts_cost', '100.00')
            ->assertJsonPath('linked_expenses', '30.00')->assertJsonPath('net_profit', '230.00');
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$wo->id}/", ['status' => 'done'])->assertOk();
        $this->actingAs($this->admin)->getJson('/api/admin/accounting/work-orders/')->assertOk()
            ->assertJsonPath('net_profit_total', '230.00');
    }

    // ===== الضمان =====

    public function test_warranty_created_on_delivery_claim_and_decision(): void
    {
        $this->enable('warranty');
        [$c, $v] = $this->customerWithVehicle();
        $old = $this->workOrder($c, $v, 'in_progress');
        $part = $this->part(5);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$old->id}/items/", ['description' => 'عمرة', 'unit_price' => 500, 'warranty_days' => 90])->assertCreated();
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$old->id}/parts/", ['part' => $part->id])->assertCreated();
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$old->id}/", ['status' => 'done'])->assertOk();
        $this->actingAs($this->staff)->patchJson("/api/admin/work-orders/{$old->id}/", ['status' => 'delivered'])->assertOk();

        $ws = $this->actingAs($this->staff)->getJson('/api/admin/warranties/')->assertOk()->assertJsonCount(2)->json();
        $this->assertTrue($ws[0]['active']);

        $new = $this->workOrder($c, $v);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/warranty-claims/", ['warranty' => $ws[0]['id']])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/link-origin/", ['origin' => $new->id])->assertStatus(400);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/link-origin/", ['origin' => $old->id])
            ->assertOk()->assertJsonPath('status', 'in_period')->assertJsonPath('origin.number', $old->number);
        $claim = $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/warranty-claims/", ['warranty' => $ws[0]['id'], 'complaint' => 'رجع الصوت'])
            ->assertCreated()->assertJsonPath('within_warranty', true)->json();
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/warranty-claims/", ['warranty' => $ws[0]['id']])->assertStatus(400);

        $this->actingAs($this->staff)->postJson("/api/admin/warranty-claims/{$claim['id']}/decide/", ['decision' => 'accepted'])->assertStatus(403);
        $this->actingAs($this->admin)->postJson("/api/admin/warranty-claims/{$claim['id']}/decide/", ['decision' => 'rejected'])->assertStatus(400);
        $this->actingAs($this->admin)->postJson("/api/admin/warranty-claims/{$claim['id']}/decide/", ['decision' => 'accepted'])
            ->assertOk()->assertJsonPath('decision', 'accepted')->assertJsonPath('decided_by_name', 'boss');
        $this->actingAs($this->staff)->getJson("/api/admin/work-orders/{$new->id}/warranty/")
            ->assertOk()->assertJsonPath('covered', true)->assertJsonPath('status', 'covered');
        $this->actingAs($this->staff)->getJson("/api/admin/work-orders/{$new->id}/")->assertJsonPath('warranty_covered', true);
        $this->actingAs($this->staff)->postJson("/api/admin/work-orders/{$new->id}/link-origin/", ['origin' => null])->assertStatus(400);
    }
}
