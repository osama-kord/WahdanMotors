<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class SiteImagesTest extends TestCase
{
    use RefreshDatabase;

    private function admin(): User
    {
        return User::create(['name' => 'a', 'username' => 'imgadmin', 'email' => 'img@example.com', 'role' => 'admin', 'password' => 'secret-Pass-1']);
    }

    public function test_replace_hide_and_reset_site_images(): void
    {
        Storage::fake('uploads');
        $this->actingAs($this->admin());
        $file = fn () => UploadedFile::fake()->create('x.webp', 20, 'image/webp');
        $path = fn (string $url) => substr($url, strlen('/uploads/'));

        $first = $this->post('/api/admin/site-images/hero/', ['image' => $file(), 'thumb' => $file()])->assertOk()->json('images.hero');
        Storage::disk('uploads')->assertExists($path($first));
        $second = $this->post('/api/admin/site-images/hero/', ['image' => $file()])->assertOk()->json('images.hero');
        $this->assertNotSame($first, $second);
        $this->assertSame([$path($second)], Storage::disk('uploads')->allFiles());
        $this->getJson('/api/site-info/')->assertJsonPath('content.images.hero', $second)->assertJsonPath('content.images.logo', null);

        $this->postJson('/api/admin/site-images/hero/hide/')->assertOk()->assertJsonPath('images.hero', 'hidden');
        $this->assertSame([], Storage::disk('uploads')->allFiles());
        $this->deleteJson('/api/admin/site-images/hero/')->assertOk()->assertJsonPath('images.hero', null);

        $this->postJson('/api/admin/site-images/logo/hide/')->assertStatus(404);
        $this->post('/api/admin/site-images/nope/', ['image' => $file()])->assertStatus(404);
        $this->post('/api/admin/site-images/logo/', ['image' => UploadedFile::fake()->create('x.svg', 5, 'image/svg+xml')])->assertStatus(400);
    }

    public function test_page_head_uses_uploaded_share_image_and_icon(): void
    {
        $dist = base_path('../frontend/dist/index.html');
        if (! is_file($dist)) {
            $this->markTestSkipped('frontend not built');
        }
        $this->get('/')->assertSee('/og-image.jpg', false)->assertSee('/favicon.svg', false);
        SiteContent::getSolo()->update(['images' => ['share' => 'site/s.jpg', 'icon' => 'site/i.png']]);
        $this->get('/')->assertSee('/uploads/site/s.jpg"', false)->assertDontSee('/og-image.jpg', false)
            ->assertSee('<link rel="icon" href="/uploads/site/i.png" />', false)->assertDontSee('/favicon.svg', false)
            ->assertSee('id="site-images"', false);
    }

    public function test_migration_moves_old_spotlight_photo(): void
    {
        SiteContent::getSolo();
        DB::table('site_contents')->update(['spotlight_image' => 'site/old.webp']);
        $migration = require database_path('migrations/2026_12_26_000002_add_images_to_site_contents_table.php');
        $migration->down();
        $migration->up();
        $this->assertSame('/uploads/site/old.webp', SiteContent::getSolo()->imageUrls()['spotlight']);
    }
}
