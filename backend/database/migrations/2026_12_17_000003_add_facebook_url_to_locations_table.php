<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** رابط صفحة الفيسبوك بتاعة الورشة، بيظهر في الفوتر وصفحة تواصل معنا. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('locations', function (Blueprint $table) {
            $table->string('facebook_url', 255)->default('');
        });
    }

    public function down(): void
    {
        Schema::table('locations', function (Blueprint $table) {
            $table->dropColumn('facebook_url');
        });
    }
};
