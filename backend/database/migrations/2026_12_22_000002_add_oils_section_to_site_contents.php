<?php

use App\Support\SiteContentDefaults;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * قسم الزيوت بقى بيتعدّل من لوحة التحكم، وعدد العربيات في «الأرقام» لو كانت فاضية.
 */
return new class extends Migration
{
    private const COLUMNS = ['oils_title_ar', 'oils_title_en', 'oils_text_ar', 'oils_text_en'];

    public function up(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            foreach (self::COLUMNS as $column) {
                $table->string($column, 300)->default('');
            }
            $table->json('oils')->nullable();
        });

        $oils = [...SiteContentDefaults::OILS_TEXT, 'oils' => json_encode(SiteContentDefaults::OILS, JSON_UNESCAPED_UNICODE)];
        // تقدير صاحب المركز: 5 عربيات في اليوم × 300 يوم × 50 سنة (1976 لـ 2026)
        $stats = json_encode([[
            'value' => '75000', 'suffix' => '+', 'label_ar' => 'عربية اتخدمت عندنا', 'label_en' => 'Cars serviced',
        ]], JSON_UNESCAPED_UNICODE);

        foreach (DB::table('site_contents')->get(['id', 'stats']) as $row) {
            $empty = empty(json_decode((string) $row->stats, true));
            DB::table('site_contents')->where('id', $row->id)->update($empty ? [...$oils, 'stats' => $stats] : $oils);
        }
    }

    public function down(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->dropColumn([...self::COLUMNS, 'oils']);
        });
    }
};
