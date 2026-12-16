<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('vehicles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('customer_id')->constrained()->cascadeOnDelete();
            $table->string('make', 60)->default('');
            $table->string('model', 60)->default('');
            $table->unsignedInteger('year')->nullable();
            $table->string('plate_number', 20)->default('');
            $table->string('vin', 40)->default('');
            $table->string('color', 30)->default('');
            $table->unsignedInteger('mileage')->nullable();
            $table->unsignedInteger('last_service_mileage')->nullable();
            $table->date('next_maintenance_date')->nullable();
            $table->unsignedInteger('service_interval_months')->default(6);
            $table->unsignedInteger('service_interval_km')->default(10000);
            $table->string('vehicle_type', 20)->default('');
            $table->text('notes')->default('');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vehicles');
    }
};
