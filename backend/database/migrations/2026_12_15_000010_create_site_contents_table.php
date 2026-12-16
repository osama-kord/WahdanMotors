<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('site_contents', function (Blueprint $table) {
            $table->id();
            $table->string('phone', 20)->default('');
            $table->string('whatsapp', 20)->default('');
            $table->string('hero_badge_ar', 80)->default('');
            $table->string('hero_badge_en', 80)->default('');
            $table->string('hero_title_ar', 120)->default('');
            $table->string('hero_title_en', 120)->default('');
            $table->string('hero_highlight_ar', 80)->default('');
            $table->string('hero_highlight_en', 80)->default('');
            $table->string('hero_subtitle_ar', 300)->default('');
            $table->string('hero_subtitle_en', 300)->default('');
            $table->json('trust_items')->nullable();
            $table->json('strip_items')->nullable();
            $table->json('why_cards')->nullable();
            $table->json('steps')->nullable();
            $table->string('spotlight_title_ar', 120)->default('');
            $table->string('spotlight_title_en', 120)->default('');
            $table->string('spotlight_text_ar', 300)->default('');
            $table->string('spotlight_text_en', 300)->default('');
            $table->json('spotlight_bullets')->nullable();
            $table->string('footer_text_ar', 300)->default('');
            $table->string('footer_text_en', 300)->default('');
            $table->json('hours')->nullable();
            $table->boolean('is_published')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('site_contents');
    }
};
