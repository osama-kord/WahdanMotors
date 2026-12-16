<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * أقسام الرئيسية اللي صاحب المركز بيملاها بنفسه: الأرقام، آراء العملاء،
 * الماركات، الأسئلة الشائعة، لينك تقييمات جوجل، وصورة قسم الفحص.
 * كلها فاضية في الأول، والقسم مبيظهرش غير لما يتملي.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->json('stats')->nullable();
            $table->json('testimonials')->nullable();
            $table->json('brands')->nullable();
            $table->json('faqs')->nullable();
            $table->string('reviews_url', 500)->default('');
            $table->string('spotlight_image')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('site_contents', function (Blueprint $table) {
            $table->dropColumn(['stats', 'testimonials', 'brands', 'faqs', 'reviews_url', 'spotlight_image']);
        });
    }
};
