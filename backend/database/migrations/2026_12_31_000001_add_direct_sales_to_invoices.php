<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * البيع المباشر: فاتورة من غير أمر شغل، وقطعها بتتخصم من المخزن.
 * الفواتير القديمة بتفضل direct_sale = false، فأرقام التقارير القديمة مبتتغيرش.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('invoices', function (Blueprint $table) {
            $table->boolean('direct_sale')->default(false);
        });
        Schema::table('invoice_lines', function (Blueprint $table) {
            $table->foreignId('part_id')->nullable()->constrained()->restrictOnDelete();
            $table->decimal('unit_cost', 10, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('invoice_lines', function (Blueprint $table) {
            $table->dropConstrainedForeignId('part_id');
            $table->dropColumn('unit_cost');
        });
        Schema::table('invoices', fn (Blueprint $table) => $table->dropColumn('direct_sale'));
    }
};
