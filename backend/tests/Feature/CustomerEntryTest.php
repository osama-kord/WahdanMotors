<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\User;
use App\Support\PhoneNumber;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerEntryTest extends TestCase
{
    use RefreshDatabase;

    public function test_every_way_of_writing_a_number_is_accepted_and_stored_the_same(): void
    {
        foreach (['01012345678', '+201012345678', '00201012345678', '201012345678', '1012345678', '+20 10 1234-5678',
            '٠١٠١٢٣٤٥٦٧٨', "\u{202A}+20 101 234 5678\u{202C}", '(010) 1234 5678'] as $written) {
            $this->assertTrue(PhoneNumber::isValid($written), $written);
            $this->assertSame('01012345678', PhoneNumber::clean($written), $written);
            $this->assertSame('mobile', PhoneNumber::kind($written), $written);
        }
        $this->assertSame('0403354820', PhoneNumber::clean('+20403354820'));
        $this->assertSame('landline', PhoneNumber::kind('0403354820'));
        foreach (['', '123', 'abc', '01012345678x', null] as $bad) {
            $this->assertFalse(PhoneNumber::isValid($bad), (string) $bad);
        }
    }

    public function test_customer_form_sends_plus_20_and_is_saved(): void
    {
        config(['services.callmebot.apikey' => '']);
        $this->actingAs(User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@test.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']));

        // شاشة العملاء بتبعت الرقم بالشكل ده دايمًا
        $id = $this->postJson('/api/admin/customers/', ['name' => 'أحمد', 'phone' => '+201012345678'])
            ->assertCreated()->assertJsonPath('phone', '01012345678')->json('id');
        $this->patchJson("/api/admin/customers/{$id}/", ['name' => 'أحمد علي', 'phone' => '+201012345678'])->assertOk();

        // عميل قديم متخزن بـ +20 بيتعرف عليه برضه
        Customer::create(['name' => 'قديم', 'phone' => '+201112345678']);
        $this->postJson('/api/admin/customers/', ['name' => 'مكرر', 'phone' => '01112345678'])
            ->assertStatus(400)->assertJsonPath('duplicate_customer.name', 'قديم');
    }

    /** الشاشات بتبعت الخانات الفاضية "" وLaravel بيحوّلها null: مينفعش السيرفر يقع. */
    public function test_empty_optional_fields_never_break_saving(): void
    {
        $this->actingAs(User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@test.com', 'role' => 'admin', 'password' => 'Str0ng!Initial9']));
        $customer = Customer::create(['name' => 'أحمد', 'phone' => '01012345678']);
        $empty = fn (string ...$keys) => array_fill_keys($keys, '');

        $car = $this->postJson('/api/admin/vehicles/', ['customer' => $customer->id, 'make' => 'تويوتا', 'model' => 'كورولا',
            ...$empty('year', 'plate_number', 'vin', 'color', 'mileage', 'next_maintenance_date', 'vehicle_type', 'notes')])
            ->assertCreated()->assertJsonPath('plate_number', '')->json('id');
        $this->patchJson("/api/admin/vehicles/{$car}/", $empty('year', 'plate_number', 'mileage', 'next_maintenance_date', 'vehicle_type', 'notes'))->assertOk();

        $partFields = $empty('name_en', 'unit', 'cost_price', 'sale_price', 'reorder_level', 'warranty_days', 'location');
        $part = $this->postJson('/api/admin/parts/', ['code' => 'A', 'name_ar' => 'فلتر', ...$partFields])->assertCreated()->json('id');
        $this->patchJson("/api/admin/parts/{$part}/", $partFields)->assertOk();

        $order = $this->postJson('/api/admin/work-orders/', ['customer' => $customer->id, 'vehicle' => $car,
            ...$empty('technician', 'complaint', 'diagnosis', 'notes')])->assertCreated()->json('id');
        $this->patchJson("/api/admin/work-orders/{$order}/", $empty('technician', 'complaint', 'diagnosis', 'notes'))->assertOk();

        $invoice = $this->postJson('/api/admin/invoices/', ['customer' => $customer->id, ...$empty('notes', 'tax_rate', 'discount')])->assertCreated()->json('id');
        $this->patchJson("/api/admin/invoices/{$invoice}/", $empty('notes', 'tax_rate', 'discount', 'due_at'))->assertOk();
    }
}
