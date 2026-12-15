<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->dropColumn(['car_type', 'car_model', 'plate_number', 'next_maintenance_date']);
        });
    }

    public function down(): void
    {
        Schema::table('customers', function (Blueprint $table) {
            $table->string('car_type')->default('');
            $table->string('car_model')->default('');
            $table->string('plate_number')->default('');
            $table->date('next_maintenance_date')->nullable();
        });
    }
};
