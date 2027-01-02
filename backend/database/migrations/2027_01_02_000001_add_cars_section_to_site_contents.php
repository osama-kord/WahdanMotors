<?php

use App\Support\SiteContentDefaults;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * قسم «العربيات اللي بنشتغل عليها»: بيتملي بكلام المركز، وبيتعدّل من لوحة التحكم.
 */
return new class extends Migration
{
    private const COLUMNS = ['cars_title_ar', 'cars_title_en', 'cars_text_ar', 'cars_text_en'];

    public function up(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            foreach (self::COLUMNS as $column) {
                $table->string($column, 300)->default('');
            }
            $table->json('cars')->nullable();
        });

        DB::table('site_contents')->update([
            ...SiteContentDefaults::CARS_TEXT,
            'cars' => json_encode(SiteContentDefaults::CARS, JSON_UNESCAPED_UNICODE),
        ]);
    }

    public function down(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->dropColumn([...self::COLUMNS, 'cars']);
        });
    }
};
