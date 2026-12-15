<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('workshop_settings', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('daily_capacity')->default(8);
            $table->unsignedInteger('max_per_slot')->default(2);
            $table->unsignedInteger('slot_minutes')->default(60);
            $table->time('open_time')->default('09:00:00');
            $table->time('close_time')->default('18:00:00');
            $table->string('working_days', 20)->default('0,1,2,3,4,6');
            $table->json('hours')->nullable();
            $table->boolean('addon_quotations')->default(false);
            $table->boolean('addon_inspections')->default(false);
            $table->boolean('addon_technicians')->default(false);
            $table->boolean('addon_accounting')->default(false);
            $table->boolean('addon_warranty')->default(false);
            $table->boolean('addon_stats')->default(false);
            $table->boolean('addon_audit')->default(false);
            $table->boolean('addon_campaigns')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('workshop_settings');
    }
};
