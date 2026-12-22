<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class OilsContentTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::create(['name' => $role, 'username' => "oils{$role}", 'email' => "oils{$role}@example.com",
            'role' => $role, 'password' => 'secret-Pass-1']);
    }

    public function test_admin_edits_oils_and_removed_uploads_are_deleted(): void
    {
        Storage::fake('uploads');
        $admin = $this->user('admin');
        $this->getJson('/api/site-info/')->assertOk()->assertJsonCount(5, 'content.oils')
            ->assertJsonPath('content.oils.1.specs', 'SP4 HP');

        $file = fn () => UploadedFile::fake()->create('oil.webp', 20, 'image/webp');
        $this->actingAs($this->user('staff'))->post('/api/admin/site-content/oil-image/', ['image' => $file()])->assertStatus(403);
        $image = $this->actingAs($admin)->post('/api/admin/site-content/oil-image/', ['image' => $file()])
            ->assertOk()->json('image');
        $path = substr($image, strlen('/uploads/'));
        Storage::disk('uploads')->assertExists($path);

        $row = ['image' => $image, 'name' => 'ATF', 'specs' => 'SP3', 'type_ar' => 'زيت فتيس', 'type_en' => ''];
        $patch = fn (array $body) => $this->actingAs($admin)->patchJson('/api/admin/site-content/', $body);
        $patch(['oils' => [$row], 'oils_title_ar' => 'زيوتنا'])->assertOk();
        $this->getJson('/api/site-info/')->assertJsonPath('content.oils.0', $row)->assertJsonPath('content.oils_title_ar', 'زيوتنا');

        foreach (['', 'https://evil.com/x.webp', '/uploads/oils/../site/x.webp'] as $bad) {
            $patch(['oils' => [[...$row, 'image' => $bad]]])->assertStatus(400);
        }
        Storage::disk('uploads')->assertExists($path);

        $patch(['oils' => []])->assertOk()->assertJsonCount(0, 'oils');
        Storage::disk('uploads')->assertMissing($path);
    }

    public function test_migration_fills_existing_site_but_keeps_owner_numbers(): void
    {
        $migration = require database_path('migrations/2026_12_22_000002_add_oils_section_to_site_contents.php');
        SiteContent::getSolo();
        $migration->down();
        $migration->up();
        $this->assertSame('75000', SiteContent::getSolo()->stats[0]['value']);
        $this->assertCount(5, SiteContent::getSolo()->oils);

        $mine = [['value' => '4.8', 'suffix' => '', 'label_ar' => 'تقييم جوجل', 'label_en' => '']];
        SiteContent::getSolo()->update(['stats' => $mine]);
        $migration->down();
        $migration->up();
        $this->assertSame($mine, SiteContent::getSolo()->stats);
    }
}
