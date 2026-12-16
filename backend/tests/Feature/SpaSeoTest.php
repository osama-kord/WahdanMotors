<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SpaSeoTest extends TestCase
{
    use RefreshDatabase;

    public function test_robots_follows_publish_flag_and_sitemap_lists_public_pages(): void
    {
        $content = SiteContent::getSolo();
        $content->is_published = true;
        $content->save();
        $this->get('/robots.txt')->assertOk()->assertSee('Disallow: /admin')->assertSee('Sitemap:');
        $content->is_published = false;
        $content->save();
        $this->get('/robots.txt')->assertOk()->assertSee("Disallow: /\n", false);
        $this->get('/sitemap.xml')->assertOk()->assertSee('/services</loc>', false)->assertSee('/offers</loc>', false)->assertDontSee('/admin');
    }

    public function test_spa_pages_get_server_side_titles_and_unknown_paths_404(): void
    {
        if (! is_file(base_path('../frontend/dist/index.html')) && ! is_file(public_path('index.html'))) {
            $this->markTestSkipped('frontend not built');
        }
        $this->get('/services')->assertOk()->assertSee('<title>خدمات المركز | وهدان موتورز</title>', false)
            ->assertSee('application/ld+json', false);
        $this->get('/admin')->assertOk()->assertSee('noindex', false);
        $this->get('/no-such-page')->assertNotFound()->assertSee('الصفحة مش موجودة', false);
        $this->get('/missing.js')->assertNotFound();
        $this->get('/../.env')->assertNotFound();
    }
}
