<?php

namespace Tests\Feature;

use App\Models\SiteContent;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CarsContentTest extends TestCase
{
    use RefreshDatabase;

    public function test_cars_section_shows_and_is_editable(): void
    {
        $this->getJson('/api/site-info/')->assertOk()->assertJsonCount(4, 'content.cars')
            ->assertJsonPath('content.cars_text_ar', 'موديلات 2006 وأحدث')
            ->assertJsonPath('content.cars.3.work_ar', 'صيانة بس.');

        $this->actingAs(User::create(['name' => 'a', 'username' => 'a', 'email' => 'a@example.com', 'role' => 'admin', 'password' => 'secret-Pass-1']));
        $row = ['name_ar' => 'كوري', 'name_en' => '', 'makes_ar' => 'كيا، هيونداي', 'makes_en' => '', 'work_ar' => 'عفشة', 'work_en' => ''];
        $this->patchJson('/api/admin/site-content/', ['cars' => [[...$row, 'work_ar' => '']]])->assertStatus(400);
        $this->patchJson('/api/admin/site-content/', ['cars' => [$row], 'cars_text_ar' => 'من 2010'])->assertOk();
        $this->getJson('/api/site-info/')->assertJsonPath('content.cars', [$row])->assertJsonPath('content.cars_text_ar', 'من 2010');
    }

    public function test_migration_fills_the_existing_site(): void
    {
        $migration = require database_path('migrations/2027_01_02_000001_add_cars_section_to_site_contents.php');
        SiteContent::getSolo();
        $migration->down();
        $migration->up();
        $this->assertCount(4, SiteContent::getSolo()->cars);
        $this->assertSame('العربيات اللي بنشتغل عليها', SiteContent::getSolo()->cars_title_ar);
    }
}
