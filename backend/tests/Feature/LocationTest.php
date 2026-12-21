<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** موقع الورشة: كل الحقول اللي في الفورم لازم تتحفظ وترجع، ومنها رقم الواتساب. */
class LocationTest extends TestCase
{
    use RefreshDatabase;

    public function test_whatsapp_is_saved_on_create_and_update_and_reaches_site_info(): void
    {
        $admin = User::create(['name' => 'boss', 'username' => 'boss', 'email' => 'boss@test.com',
            'role' => 'admin', 'password' => 'Str0ng!Initial9']);

        $id = $this->actingAs($admin)->postJson('/api/admin/locations/', [
            'name_ar' => 'مركز وهدان موتورز',
            'address_ar' => 'طنطا',
            'phone' => '0403354820',
            'whatsapp' => '201012345678',
        ])->assertCreated()->assertJsonPath('whatsapp', '201012345678')->json('id');

        $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['whatsapp' => '201098765432'])
            ->assertOk()->assertJsonPath('whatsapp', '201098765432');

        $this->actingAs($admin)->getJson('/api/admin/locations/')
            ->assertOk()->assertJsonPath('0.whatsapp', '201098765432');

        $this->getJson('/api/site-info/')
            ->assertOk()
            ->assertJsonPath('phone', '0403354820')
            ->assertJsonPath('whatsapp', '201098765432');

        // تفريغه مع رقم أرضي بس: الأرضي مالوش واتساب، فالزرار يستخبى بدل ما يفتح رقم غلط
        $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['whatsapp' => null])
            ->assertOk()->assertJsonPath('whatsapp', '');
        $this->getJson('/api/site-info/')->assertJsonPath('whatsapp', '');

        // الموبايل بيظهر تحت الأرضي، والواتساب الفاضي بيروح للموبايل مش للأرضي
        $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['mobile' => '01012345678'])
            ->assertOk()->assertJsonPath('mobile', '01012345678');
        $this->getJson('/api/site-info/')
            ->assertJsonPath('mobile', '01012345678')
            ->assertJsonPath('whatsapp', '01012345678');
    }

    public function test_facebook_link_is_validated_and_reaches_site_info(): void
    {
        $admin = User::create(['name' => 'boss', 'username' => 'boss', 'email' => 'boss@test.com',
            'role' => 'admin', 'password' => 'Str0ng!Initial9']);
        $id = $this->actingAs($admin)->postJson('/api/admin/locations/', [
            'name_ar' => 'مركز وهدان موتورز',
            'address_ar' => 'طنطا',
            'facebook_url' => 'https://www.facebook.com/wahdanmotors',
        ])->assertCreated()->assertJsonPath('facebook_url', 'https://www.facebook.com/wahdanmotors')->json('id');

        $this->getJson('/api/site-info/')->assertOk()->assertJsonPath('facebook', 'https://www.facebook.com/wahdanmotors');

        // مش أي لينك: لازم يكون فيسبوك وبـ http/https (يمنع javascript: وروابط تانية)
        foreach (['javascript:alert(1)', 'https://evil.com/facebook.com', 'https://facebook.com.evil.com/x', 'facebook.com/wahdanmotors'] as $bad) {
            $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['facebook_url' => $bad])
                ->assertStatus(400)->assertJsonStructure(['facebook_url']);
        }
        $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['facebook_url' => 'https://m.facebook.com/wahdanmotors'])
            ->assertOk()->assertJsonPath('facebook_url', 'https://m.facebook.com/wahdanmotors');

        // الفورم بيبعت '' لما الخانة فاضية
        $this->actingAs($admin)->patchJson("/api/admin/locations/{$id}/", ['facebook_url' => ''])
            ->assertOk()->assertJsonPath('facebook_url', '');
        $this->getJson('/api/site-info/')->assertJsonPath('facebook', '');
    }
}
