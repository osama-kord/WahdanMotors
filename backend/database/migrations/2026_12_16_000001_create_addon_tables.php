<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * جداول الإضافات: المقايسات، الفحص، الفنيين والمهام، الحسابات والمشتريات، الضمان —
 * نفس موديلات نسخة Django بالظبط.
 */
return new class extends Migration
{
    public function up(): void
    {
        // ── الفنيين ─────────────────────────────────────────
        Schema::create('technicians', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->string('phone', 30)->default('');
            $table->string('specialty', 20)->default('general');
            $table->string('status', 20)->default('active');
            $table->text('notes')->default('');
            $table->timestamps();
        });

        // ── المقايسات ───────────────────────────────────────
        Schema::create('quotations', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->default('');
            $table->unsignedInteger('version')->default(1);
            $table->string('public_token', 32)->unique();
            $table->foreignId('customer_id')->constrained()->restrictOnDelete();
            $table->foreignId('vehicle_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('work_order_id')->nullable()->constrained()->nullOnDelete();
            $table->string('status', 12)->default('draft');
            $table->text('notes')->default('');
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('decided_at')->nullable();
            $table->string('created_by', 150)->default('');
            $table->timestamps();
            $table->unique(['number', 'version']);
        });

        Schema::create('quotation_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('quotation_id')->constrained()->cascadeOnDelete();
            $table->string('kind', 10)->default('labor');
            $table->foreignId('part_id')->nullable()->constrained()->restrictOnDelete();
            $table->string('description', 200);
            $table->string('details', 300)->default('');
            $table->decimal('quantity', 8, 2)->default(1);
            $table->decimal('unit_price', 10, 2)->default(0);
            $table->string('decision', 10)->default('pending');
            $table->timestamp('decided_at')->nullable();
            $table->string('decided_via', 12)->default('');
            $table->string('decided_by', 150)->default('');
            $table->string('decision_note', 300)->default('');
            $table->timestamps();
        });

        // ── الحسابات والمشتريات ─────────────────────────────
        Schema::create('suppliers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->string('phone', 30)->default('');
            $table->string('address', 200)->default('');
            $table->text('notes')->default('');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('purchase_invoices', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->unique()->default('');
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->string('supplier_ref', 60)->default('');
            $table->date('date')->nullable();
            $table->string('status', 10)->default('draft');
            $table->text('notes')->default('');
            $table->timestamp('received_at')->nullable();
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('purchase_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_invoice_id')->constrained()->cascadeOnDelete();
            $table->foreignId('part_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('quantity')->default(1);
            $table->decimal('unit_cost', 10, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('supplier_payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supplier_id')->constrained()->restrictOnDelete();
            $table->foreignId('purchase_invoice_id')->constrained()->restrictOnDelete();
            $table->decimal('amount', 10, 2);
            $table->string('method', 10)->default('cash');
            $table->date('paid_at')->index();
            $table->string('note', 200)->default('');
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('supplier_returns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_invoice_id')->constrained()->restrictOnDelete();
            $table->foreignId('purchase_line_id')->constrained()->restrictOnDelete();
            $table->unsignedInteger('quantity');
            $table->decimal('unit_cost', 10, 2);
            $table->string('reason', 200)->default('');
            $table->date('returned_at')->index();
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('expense_categories', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80)->unique();
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        // ── ربط الجداول الموجودة بالإضافات ──────────────────
        Schema::table('work_orders', function (Blueprint $table) {
            $table->foreignId('technician_ref_id')->nullable()->constrained('technicians')->nullOnDelete();
        });
        Schema::table('work_order_items', function (Blueprint $table) {
            $table->foreignId('quotation_line_id')->nullable()->unique()->constrained('quotation_lines')->nullOnDelete();
        });
        Schema::table('part_usages', function (Blueprint $table) {
            $table->foreignId('quotation_line_id')->nullable()->unique()->constrained('quotation_lines')->nullOnDelete();
        });
        Schema::table('invoices', function (Blueprint $table) {
            $table->foreignId('quotation_id')->nullable()->constrained('quotations')->nullOnDelete();
        });
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->foreignId('purchase_invoice_id')->nullable()->constrained('purchase_invoices')->nullOnDelete();
        });

        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->date('date')->index();
            $table->foreignId('expense_category_id')->constrained()->restrictOnDelete();
            $table->decimal('amount', 10, 2);
            $table->string('method', 10)->default('cash');
            $table->string('description', 200)->default('');
            $table->foreignId('work_order_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        // ── الفحص والتشخيص ─────────────────────────────────
        Schema::create('inspection_templates', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('vehicle_type', 20)->default('');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('inspection_template_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_template_id')->constrained()->cascadeOnDelete();
            $table->string('system', 20);
            $table->string('name', 120);
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('inspections', function (Blueprint $table) {
            $table->id();
            $table->string('number', 20)->unique()->default('');
            $table->string('public_token', 40)->unique();
            $table->foreignId('work_order_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('vehicle_id')->constrained()->restrictOnDelete();
            $table->foreignId('customer_id')->constrained()->restrictOnDelete();
            $table->foreignId('inspection_template_id')->nullable()->constrained()->nullOnDelete();
            $table->string('stage', 12)->default('diagnosis');
            $table->string('status', 12)->default('draft');
            $table->unsignedInteger('mileage')->nullable();
            $table->string('fuel_level', 16)->default('');
            $table->string('warning_lights', 200)->default('');
            $table->text('exterior_notes')->default('');
            $table->string('belongings', 200)->default('');
            $table->text('summary')->default('');
            $table->string('inspector', 80)->default('');
            $table->timestamp('shared_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->string('created_by', 150)->default('');
            $table->timestamps();
        });

        Schema::create('inspection_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_id')->constrained()->cascadeOnDelete();
            $table->foreignId('inspection_template_item_id')->nullable()->constrained()->nullOnDelete();
            $table->string('system', 20);
            $table->string('name', 120);
            $table->unsignedInteger('position')->default(0);
            $table->string('condition', 12)->default('unchecked');
            $table->string('severity', 10)->default('');
            $table->text('notes')->default('');
            $table->timestamps();
        });

        Schema::create('inspection_photos', function (Blueprint $table) {
            $table->id();
            $table->foreignId('inspection_id')->constrained()->cascadeOnDelete();
            $table->foreignId('inspection_item_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('path', 300)->default('');
            $table->string('caption', 200)->default('');
            $table->timestamps();
        });

        // ── المهام ومراجعة الجودة ───────────────────────────
        Schema::create('work_tasks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->string('title', 150);
            $table->text('notes')->default('');
            $table->foreignId('responsible_id')->nullable()->constrained('technicians')->nullOnDelete();
            $table->string('status', 20)->default('pending');
            $table->timestamp('due_at')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('technician_work_task', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_task_id')->constrained()->cascadeOnDelete();
            $table->foreignId('technician_id')->constrained()->cascadeOnDelete();
            $table->unique(['work_task_id', 'technician_id']);
        });

        Schema::create('quality_reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->string('result', 10);
            $table->text('notes')->default('');
            $table->foreignId('reviewer_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->useCurrent();
        });

        // ── الضمان ─────────────────────────────────────────
        Schema::create('warranties', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_order_item_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->foreignId('part_usage_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('description', 200);
            $table->unsignedInteger('days');
            $table->date('start_date');
            $table->date('end_date');
            $table->string('notes', 200)->default('');
            $table->timestamps();
        });

        Schema::create('warranty_claims', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->foreignId('warranty_id')->constrained()->restrictOnDelete();
            $table->text('complaint')->default('');
            $table->boolean('within_warranty');
            $table->string('decision', 10)->default('pending');
            $table->text('reason')->default('');
            $table->foreignId('decided_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('decided_at')->nullable();
            $table->foreignId('created_by_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('warranty_claims');
        Schema::dropIfExists('warranties');
        Schema::dropIfExists('quality_reviews');
        Schema::dropIfExists('technician_work_task');
        Schema::dropIfExists('work_tasks');
        Schema::dropIfExists('inspection_photos');
        Schema::dropIfExists('inspection_items');
        Schema::dropIfExists('inspections');
        Schema::dropIfExists('inspection_template_items');
        Schema::dropIfExists('inspection_templates');
        Schema::dropIfExists('expenses');

        Schema::table('stock_movements', fn (Blueprint $t) => $t->dropConstrainedForeignId('purchase_invoice_id'));
        Schema::table('invoices', fn (Blueprint $t) => $t->dropConstrainedForeignId('quotation_id'));
        Schema::table('part_usages', fn (Blueprint $t) => $t->dropConstrainedForeignId('quotation_line_id'));
        Schema::table('work_order_items', fn (Blueprint $t) => $t->dropConstrainedForeignId('quotation_line_id'));
        Schema::table('work_orders', fn (Blueprint $t) => $t->dropConstrainedForeignId('technician_ref_id'));

        Schema::dropIfExists('expense_categories');
        Schema::dropIfExists('supplier_returns');
        Schema::dropIfExists('supplier_payments');
        Schema::dropIfExists('purchase_lines');
        Schema::dropIfExists('purchase_invoices');
        Schema::dropIfExists('suppliers');
        Schema::dropIfExists('quotation_lines');
        Schema::dropIfExists('quotations');
        Schema::dropIfExists('technicians');
    }
};
