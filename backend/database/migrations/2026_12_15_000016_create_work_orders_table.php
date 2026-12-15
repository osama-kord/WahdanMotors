<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_orders', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->unique()->default('');
            $table->foreignId('customer_id')->constrained()->restrictOnDelete();
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('booking_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('status', 20)->default('open');
            $table->string('technician', 80)->default('');
            $table->foreignId('origin_work_order_id')->nullable()->constrained('work_orders')->nullOnDelete();
            $table->unsignedInteger('mileage_in')->nullable();
            $table->text('complaint')->default('');
            $table->text('diagnosis')->default('');
            $table->text('notes')->default('');
            $table->decimal('discount', 10, 2)->default(0);
            $table->decimal('tax_rate', 5, 2)->default(0);
            $table->timestamp('opened_at')->useCurrent();
            $table->timestamp('closed_at')->nullable();
            $table->string('source', 60)->default('');
            $table->string('utm_medium', 60)->default('');
            $table->string('utm_campaign', 80)->default('');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_orders');
    }
};
