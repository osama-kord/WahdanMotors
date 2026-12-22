<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CustomerReviewsMigrationTest extends TestCase
{
    use RefreshDatabase;

    private function runMigration(): void
    {
        (require database_path('migrations/2026_12_22_000001_add_customer_reviews_to_site_contents.php'))->up();
    }

    public function test_fills_empty_reviews_and_link(): void
    {
        SiteContent::getSolo();
        $this->runMigration();

        $this->getJson('/api/site-info/')->assertOk()
            ->assertJsonCount(7, 'content.testimonials')
            ->assertJsonPath('content.testimonials.0.name', 'mostafa shehata')
            ->assertJsonPath('content.reviews_url', 'https://maps.app.goo.gl/GrxwkzB1ZEZvRGYf7');
    }

    public function test_keeps_what_the_owner_already_entered(): void
    {
        $mine = [['name' => 'محمد', 'car' => '', 'rating' => '5', 'text_ar' => 'شغل نضيف', 'text_en' => '']];
        SiteContent::getSolo()->update(['testimonials' => $mine, 'reviews_url' => 'https://g.page/mine']);
        $this->runMigration();

        $this->assertSame($mine, SiteContent::getSolo()->testimonials);
        $this->assertSame('https://g.page/mine', SiteContent::getSolo()->reviews_url);
    }
}
