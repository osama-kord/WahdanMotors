<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->foreignId('customer_id')->nullable()->after('service_id')->constrained()->nullOnDelete();
            $table->foreignId('vehicle_id')->nullable()->after('customer_id')->constrained()->nullOnDelete();
            $table->string('source', 60)->default('');
            $table->string('utm_medium', 60)->default('');
            $table->string('utm_campaign', 80)->default('');
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('vehicle_id');
            $table->dropConstrainedForeignId('customer_id');
            $table->dropColumn(['source', 'utm_medium', 'utm_campaign']);
        });
    }
};
