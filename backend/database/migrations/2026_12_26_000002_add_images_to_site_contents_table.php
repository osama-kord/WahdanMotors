<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** صور الموقع الثابتة في مكان واحد. صورة قسم الفحص المرفوعة قبل كده بتتنقل، وعمودها القديم مبقاش مستخدم. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->json('images')->nullable();
        });
        foreach (DB::table('site_contents')->whereNotNull('spotlight_image')->where('spotlight_image', '!=', '')->get(['id', 'spotlight_image']) as $row) {
            DB::table('site_contents')->where('id', $row->id)->update(['images' => json_encode(['spotlight' => $row->spotlight_image])]);
        }
    }

    public function down(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->dropColumn('images');
        });
    }
};
