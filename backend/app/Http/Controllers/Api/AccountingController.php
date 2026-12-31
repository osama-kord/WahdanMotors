<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\Part;
use App\Models\PurchaseInvoice;
use App\Models\PurchaseLine;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierPayment;
use App\Models\SupplierReturn;
use App\Models\WorkOrder;
use App\Services\AuditLogger;
use App\Support\Money;
use App\Support\Permissions;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * الحسابات والمشتريات: مصروفات وتصنيفاتها، موردين، فواتير شراء بتزوّد المخزن عند الاستلام،
 * دفعات ومرتجعات للمورد، وتقارير مالية (إيراد / فواتير / محصّل / مديونيات / ربح فعلي).
 */
class AccountingController extends Controller
{
    public const PAY_METHODS = [
        'cash' => 'كاش', 'card' => 'كارت / فيزا', 'transfer' => 'تحويل بنكي',
        'wallet' => 'محفظة إلكترونية', 'other' => 'أخرى',
    ];

    public function __construct(private AuditLogger $audit)
    {
    }

    private function err(Request $request, string $ar, string $en, int $status = 400): JsonResponse
    {
        return response()->json(['detail' => UiLang::tr($request, $ar, $en)], $status);
    }

    private function canSeeMoney(Request $request): bool
    {
        return Permissions::has($request->user(), 'accounting');
    }

    private function adminOnly(): JsonResponse
    {
        return response()->json(['detail' => 'هذه العملية للمدير فقط'], 403);
    }

    private function parseDate(mixed $raw): ?Carbon
    {
        if (! is_string($raw) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $raw)) {
            return null;
        }
        try {
            $d = Carbon::createFromFormat('!Y-m-d', $raw);

            return $d && $d->format('Y-m-d') === $raw ? $d : null;
        } catch (\Throwable) {
            return null;
        }
    }

    private function parseAmount(mixed $raw): ?float
    {
        if (! is_numeric($raw)) {
            return null;
        }
        $v = round((float) $raw, 2);

        return is_finite($v) ? $v : null;
    }

    // ---------------------------------------------------------------- expense categories

    private static function category(ExpenseCategory $c): array
    {
        return ['id' => $c->id, 'name' => $c->name, 'is_active' => (bool) $c->is_active,
            'expenses_count' => $c->expenses()->count()];
    }

    private function categoryErrors(Request $request, ?ExpenseCategory $inst): array
    {
        if (! $request->has('name') && $inst) {
            return [];
        }
        $name = trim((string) ($request->input('name') ?? ''));
        if ($name === '') {
            return ['name' => [UiLang::tr($request, 'اسم التصنيف مطلوب', 'The category name is required')]];
        }
        if (mb_strlen($name) > 80) {
            return ['name' => [UiLang::tr($request, 'الاسم طويل (80 حرف بالكتير)', 'The name is too long (80 characters max)')]];
        }
        $dup = ExpenseCategory::whereRaw('LOWER(name) = ?', [mb_strtolower($name)]);
        if ($inst) {
            $dup->where('id', '!=', $inst->id);
        }

        return $dup->exists() ? ['name' => [UiLang::tr($request, 'فيه تصنيف بنفس الاسم ده', 'A category with that name already exists')]] : [];
    }

    public function categoriesIndex(): JsonResponse
    {
        return response()->json(ExpenseCategory::orderBy('name')->get()->map(fn ($c) => self::category($c))->values());
    }

    public function categoriesStore(Request $request): JsonResponse
    {
        if (! $this->canSeeMoney($request)) {
            return $this->adminOnly();
        }
        if ($errors = $this->categoryErrors($request, null)) {
            return response()->json($errors, 400);
        }
        $c = ExpenseCategory::create(['name' => trim($request->input('name')),
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true]);
        $this->audit->log($request, 'expense_save', $c, $c->name, null, ['name' => $c->name], objectType: 'expensecategory');

        return response()->json(self::category($c), 201);
    }

    public function categoryShow(ExpenseCategory $category): JsonResponse
    {
        return response()->json(self::category($category));
    }

    public function categoryUpdate(Request $request, ExpenseCategory $category): JsonResponse
    {
        if ($errors = $this->categoryErrors($request, $category)) {
            return response()->json($errors, 400);
        }
        $before = ['name' => $category->name, 'is_active' => $category->is_active];
        if ($request->has('name')) {
            $category->name = trim($request->input('name'));
        }
        if ($request->has('is_active')) {
            $category->is_active = $request->boolean('is_active');
        }
        $category->save();
        $this->audit->log($request, 'expense_save', $category, $category->name, $before,
            ['name' => $category->name, 'is_active' => $category->is_active], objectType: 'expensecategory');

        return response()->json(self::category($category));
    }

    public function categoryDestroy(Request $request, ExpenseCategory $category): JsonResponse
    {
        if ($category->expenses()->exists()) {
            return $this->err($request, 'التصنيف عليه مصروفات. وقّفه (غير متاح) بدل ما تحذفه.',
                'This category has expenses. Deactivate it instead of deleting it.');
        }
        $this->audit->log($request, 'delete', $category, $category->name, ['name' => $category->name], objectType: 'expensecategory');
        $category->delete();

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- expenses

    private static function expense(Expense $e): array
    {
        $e->loadMissing(['category', 'workOrder']);

        return [
            'id' => $e->id, 'date' => $e->date?->format('Y-m-d'), 'category' => $e->expense_category_id,
            'category_name' => $e->category?->name, 'amount' => Money::fmt($e->amount), 'method' => $e->method,
            'method_label' => self::PAY_METHODS[$e->method] ?? $e->method, 'description' => $e->description,
            'work_order' => $e->work_order_id, 'work_order_number' => $e->workOrder?->number ?? '',
            'created_at' => $e->created_at?->toIso8601String(),
        ];
    }

    private function expenseSnapshot(Expense $e): array
    {
        return ['date' => $e->date?->format('Y-m-d'), 'category' => $e->category?->name, 'amount' => Money::fmt($e->amount),
            'method' => $e->method, 'description' => $e->description, 'work_order' => $e->workOrder?->number];
    }

    /** بيرجّع [errors, attrs]. */
    private function validateExpense(Request $request, ?Expense $inst): array
    {
        $partial = $inst !== null;
        $errors = [];
        $attrs = [];
        $data = $request->all();
        if (array_key_exists('date', $data) || ! $partial) {
            $raw = $data['date'] ?? null;
            if ($raw === null || $raw === '') {
                $attrs['date'] = now()->toDateString();
            } elseif ($d = $this->parseDate((string) $raw)) {
                $attrs['date'] = $d->toDateString();
            } else {
                $errors['date'] = [UiLang::tr($request, 'التاريخ مش صحيح', 'Invalid date')];
            }
        }
        if (array_key_exists('amount', $data) || ! $partial) {
            $amount = $this->parseAmount($data['amount'] ?? null);
            if ($amount === null || $amount <= 0) {
                $errors['amount'] = [UiLang::tr($request, 'المبلغ لازم يكون أكبر من صفر', 'The amount must be greater than zero')];
            } else {
                $attrs['amount'] = $amount;
            }
        }
        if (array_key_exists('category', $data) || ! $partial) {
            $cat = isset($data['category']) && $data['category'] !== '' ? ExpenseCategory::find($data['category']) : null;
            if ($cat === null) {
                $errors['category'] = [UiLang::tr($request, 'اختار التصنيف', 'Pick the category')];
            } elseif (! $cat->is_active && ! ($inst && $inst->expense_category_id === $cat->id)) {
                $errors['category'] = [UiLang::tr($request, 'التصنيف ده مش متاح', 'This category is not active')];
            } else {
                $attrs['expense_category_id'] = $cat->id;
            }
        }
        if (array_key_exists('method', $data)) {
            if (! array_key_exists((string) $data['method'], self::PAY_METHODS)) {
                $errors['method'] = [UiLang::tr($request, 'طريقة الدفع غير صحيحة', 'Invalid payment method')];
            } else {
                $attrs['method'] = $data['method'];
            }
        }
        if (array_key_exists('description', $data)) {
            $attrs['description'] = mb_substr(trim((string) ($data['description'] ?? '')), 0, 200);
        }
        if (array_key_exists('work_order', $data)) {
            if ($data['work_order'] === null || $data['work_order'] === '') {
                $attrs['work_order_id'] = null;
            } else {
                $wo = WorkOrder::find($data['work_order']);
                if ($wo === null) {
                    $errors['work_order'] = [UiLang::tr($request, 'أمر الشغل مش موجود', 'The work order was not found')];
                } elseif ($wo->status === 'cancelled') {
                    $errors['work_order'] = [UiLang::tr($request, 'أمر الشغل ده ملغي', 'This work order is cancelled')];
                } else {
                    $attrs['work_order_id'] = $wo->id;
                }
            }
        }

        return [$errors, $attrs];
    }

    public function expensesIndex(Request $request): JsonResponse
    {
        if (! $this->canSeeMoney($request)) {
            return $this->adminOnly();
        }
        $qs = Expense::with(['category', 'workOrder'])->orderByDesc('date')->orderByDesc('id');
        if ($request->query('from')) {
            $qs->where('date', '>=', $this->parseDate($request->query('from'))?->toDateString() ?? '0001-01-01');
        }
        if ($request->query('to')) {
            $qs->where('date', '<=', $this->parseDate($request->query('to'))?->toDateString() ?? '9999-12-31');
        }
        if ($c = $request->query('category')) {
            $qs->where('expense_category_id', $c);
        }
        if ($w = $request->query('work_order')) {
            $qs->where('work_order_id', $w);
        }

        return response()->json($qs->get()->map(fn ($e) => self::expense($e))->values());
    }

    public function expensesStore(Request $request): JsonResponse
    {
        [$errors, $attrs] = $this->validateExpense($request, null);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $e = Expense::create($attrs + ['created_by_id' => $request->user()?->id]);
        $e->load(['category', 'workOrder']);
        $this->audit->log($request, 'expense_save', $e, "{$e->category->name} ".Money::fmt($e->amount), null,
            $this->expenseSnapshot($e), objectType: 'expense');

        return response()->json(self::expense($e), 201);
    }

    public function expenseShow(Expense $expense): JsonResponse
    {
        return response()->json(self::expense($expense));
    }

    public function expenseUpdate(Request $request, Expense $expense): JsonResponse
    {
        [$errors, $attrs] = $this->validateExpense($request, $expense);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $before = $this->expenseSnapshot($expense);
        $expense->fill($attrs)->save();
        $expense->load(['category', 'workOrder']);
        $this->audit->log($request, 'expense_save', $expense, "{$expense->category->name} ".Money::fmt($expense->amount),
            $before, $this->expenseSnapshot($expense), objectType: 'expense');

        return response()->json(self::expense($expense));
    }

    public function expenseDestroy(Request $request, Expense $expense): JsonResponse
    {
        $this->audit->log($request, 'delete', $expense, "{$expense->category->name} ".Money::fmt($expense->amount),
            $this->expenseSnapshot($expense), objectType: 'expense');
        $expense->delete();

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- suppliers

    private static function supplier(Supplier $s): array
    {
        return [
            'id' => $s->id, 'name' => $s->name, 'phone' => $s->phone, 'address' => $s->address, 'notes' => $s->notes,
            'is_active' => (bool) $s->is_active, 'balance' => $s->balance(), 'purchases_count' => $s->purchases()->count(),
            'created_at' => $s->created_at?->toIso8601String(),
        ];
    }

    private function supplierErrors(Request $request, ?Supplier $inst): array
    {
        $errors = Validator::make($request->all(), [
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'address' => ['sometimes', 'nullable', 'string', 'max:200'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'is_active' => ['sometimes', 'boolean'],
        ])->errors()->toArray();
        if ($request->has('name') || ! $inst) {
            $name = trim((string) ($request->input('name') ?? ''));
            if ($name === '') {
                $errors['name'] = [UiLang::tr($request, 'اسم المورد مطلوب', 'The supplier name is required')];
            } elseif (mb_strlen($name) > 120) {
                $errors['name'] = [UiLang::tr($request, 'الاسم طويل (120 حرف بالكتير)', 'The name is too long (120 characters max)')];
            } else {
                $dup = Supplier::whereRaw('LOWER(name) = ?', [mb_strtolower($name)]);
                if ($inst) {
                    $dup->where('id', '!=', $inst->id);
                }
                if ($dup->exists()) {
                    $errors['name'] = [UiLang::tr($request, 'فيه مورد بنفس الاسم ده', 'A supplier with that name already exists')];
                }
            }
        }

        return $errors;
    }

    private function supplierFields(Request $request): array
    {
        $out = [];
        foreach (['name', 'phone', 'address', 'notes'] as $f) {
            if ($request->has($f)) {
                $out[$f] = trim((string) ($request->input($f) ?? ''));
            }
        }
        if ($request->has('is_active')) {
            $out['is_active'] = $request->boolean('is_active');
        }

        return $out;
    }

    public function suppliersIndex(): JsonResponse
    {
        return response()->json(Supplier::orderBy('name')->get()->map(fn ($s) => self::supplier($s))->values());
    }

    public function suppliersStore(Request $request): JsonResponse
    {
        if ($errors = $this->supplierErrors($request, null)) {
            return response()->json($errors, 400);
        }
        $s = Supplier::create($this->supplierFields($request));
        $this->audit->log($request, 'supplier_save', $s, $s->name, null, ['name' => $s->name, 'phone' => $s->phone], objectType: 'supplier');

        return response()->json(self::supplier($s->fresh()), 201);
    }

    public function supplierShow(Supplier $supplier): JsonResponse
    {
        return response()->json(self::supplier($supplier));
    }

    public function supplierUpdate(Request $request, Supplier $supplier): JsonResponse
    {
        if ($errors = $this->supplierErrors($request, $supplier)) {
            return response()->json($errors, 400);
        }
        $before = ['name' => $supplier->name, 'phone' => $supplier->phone, 'is_active' => $supplier->is_active];
        $supplier->fill($this->supplierFields($request))->save();
        $this->audit->log($request, 'supplier_save', $supplier, $supplier->name, $before,
            ['name' => $supplier->name, 'phone' => $supplier->phone, 'is_active' => $supplier->is_active], objectType: 'supplier');

        return response()->json(self::supplier($supplier));
    }

    public function supplierDestroy(Request $request, Supplier $supplier): JsonResponse
    {
        if ($supplier->purchases()->exists() || $supplier->payments()->exists()) {
            return $this->err($request, 'المورد عنده فواتير شراء. وقّفه (غير متاح) بدل ما تحذفه.',
                'This supplier has purchase invoices. Deactivate it instead of deleting it.');
        }
        $this->audit->log($request, 'delete', $supplier, $supplier->name, ['name' => $supplier->name], objectType: 'supplier');
        $supplier->delete();

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- purchases

    private static function purchase(PurchaseInvoice $p): array
    {
        $p->loadMissing(['supplier', 'lines.part', 'lines.returns', 'payments', 'returns.line.part']);

        return [
            'id' => $p->id, 'number' => $p->number, 'supplier' => $p->supplier_id, 'supplier_name' => $p->supplier?->name,
            'supplier_ref' => $p->supplier_ref, 'date' => $p->date?->format('Y-m-d'), 'status' => $p->status,
            'status_label' => PurchaseInvoice::STATUSES[$p->status] ?? $p->status, 'notes' => $p->notes,
            'received_at' => $p->received_at?->toIso8601String(),
            'lines' => $p->lines->map(fn ($l) => [
                'id' => $l->id, 'part' => $l->part_id, 'part_name' => $l->part?->name_ar, 'quantity' => $l->quantity,
                'unit_cost' => Money::fmt($l->unit_cost), 'total' => $l->total, 'returned_qty' => $l->returned_qty,
            ])->values(),
            'total' => $p->total, 'paid' => $p->paid, 'returned_total' => $p->returned_total, 'balance' => $p->balance,
            'payments' => $p->payments->map(fn ($x) => [
                'id' => $x->id, 'amount' => Money::fmt($x->amount), 'method' => $x->method,
                'method_label' => self::PAY_METHODS[$x->method] ?? $x->method,
                'paid_at' => $x->paid_at?->format('Y-m-d'), 'note' => $x->note,
            ])->values(),
            'returns' => $p->returns->map(fn ($r) => [
                'id' => $r->id, 'part' => $r->line?->part?->name_ar, 'quantity' => $r->quantity, 'total' => $r->total,
                'returned_at' => $r->returned_at?->format('Y-m-d'), 'reason' => $r->reason,
            ])->values(),
            'created_at' => $p->created_at?->toIso8601String(),
        ];
    }

    private function purchaseSnapshot(PurchaseInvoice $p): array
    {
        $p->load(['supplier', 'lines.part']);

        return ['number' => $p->number, 'supplier' => $p->supplier?->name, 'status' => $p->status, 'total' => $p->total,
            'lines' => $p->lines->map(fn ($l) => ['part' => $l->part?->name_ar, 'qty' => $l->quantity,
                'cost' => Money::fmt($l->unit_cost)])->all()];
    }

    private function freshPurchase(int $id): array
    {
        return self::purchase(PurchaseInvoice::findOrFail($id));
    }

    /** بيرجّع [errors, attrs, lines|null]. */
    private function validatePurchase(Request $request, ?PurchaseInvoice $inst): array
    {
        $data = $request->all();
        $partial = $inst !== null;
        $errors = [];
        $attrs = [];
        if (array_key_exists('supplier', $data) || ! $partial) {
            $s = ! empty($data['supplier']) ? Supplier::find($data['supplier']) : null;
            if ($s === null) {
                $errors['supplier'] = [UiLang::tr($request, 'اختار المورد', 'Pick the supplier')];
            } elseif (! $s->is_active && ! ($inst && $inst->supplier_id === $s->id)) {
                $errors['supplier'] = [UiLang::tr($request, 'المورد ده مش متاح', 'This supplier is not active')];
            } else {
                $attrs['supplier_id'] = $s->id;
            }
        }
        if (array_key_exists('supplier_ref', $data)) {
            $attrs['supplier_ref'] = mb_substr(trim((string) ($data['supplier_ref'] ?? '')), 0, 60);
        }
        if (array_key_exists('notes', $data)) {
            $attrs['notes'] = (string) ($data['notes'] ?? '');
        }
        if (array_key_exists('date', $data) && $data['date'] !== null && $data['date'] !== '') {
            $d = $this->parseDate((string) $data['date']);
            if ($d === null) {
                $errors['date'] = [UiLang::tr($request, 'التاريخ مش صحيح', 'Invalid date')];
            } else {
                $attrs['date'] = $d->toDateString();
            }
        }
        $lines = null;
        if (array_key_exists('lines', $data) || ! $partial) {
            $raw = $data['lines'] ?? [];
            if (! is_array($raw) || ! $raw) {
                $errors['lines'] = [UiLang::tr($request, 'ضيف صنف واحد على الأقل', 'Add at least one item')];
            } else {
                $lines = [];
                $lineErrors = [];
                foreach (array_values($raw) as $i => $ln) {
                    $e = [];
                    $part = is_array($ln) && ! empty($ln['part']) ? Part::find($ln['part']) : null;
                    if ($part === null) {
                        $e['part'] = [UiLang::tr($request, 'اختار الصنف', 'Pick the item')];
                    }
                    $qty = is_array($ln) && isset($ln['quantity']) && is_numeric($ln['quantity']) ? (float) $ln['quantity'] : null;
                    if ($qty === null || $qty <= 0 || $qty != floor($qty)) {
                        $e['quantity'] = [UiLang::tr($request, 'الكمية لازم تكون أكبر من صفر', 'The quantity must be greater than zero')];
                    }
                    $cost = is_array($ln) && array_key_exists('unit_cost', $ln) ? $this->parseAmount($ln['unit_cost']) : 0.0;
                    if ($cost === null || $cost < 0) {
                        $e['unit_cost'] = [UiLang::tr($request, 'سعر الشراء مينفعش يكون بالسالب', 'The purchase price cannot be negative')];
                    }
                    $lineErrors[$i] = $e;
                    if (! $e) {
                        $lines[] = ['part_id' => $part->id, 'quantity' => (int) $qty, 'unit_cost' => $cost];
                    }
                }
                if (array_filter($lineErrors)) {
                    $errors['lines'] = $lineErrors;
                }
            }
        }

        return [$errors, $attrs, $lines];
    }

    private function writeLines(PurchaseInvoice $p, array $lines): void
    {
        $p->lines()->delete();
        foreach ($lines as $ln) {
            PurchaseLine::create($ln + ['purchase_invoice_id' => $p->id]);
        }
    }

    public function purchasesIndex(Request $request): JsonResponse
    {
        $qs = PurchaseInvoice::with(['supplier', 'lines.part', 'lines.returns', 'payments', 'returns.line.part'])
            ->orderByDesc('date')->orderByDesc('id');
        if ($s = $request->query('supplier')) {
            $qs->where('supplier_id', $s);
        }
        if ($st = $request->query('status')) {
            $qs->where('status', $st);
        }

        return response()->json($qs->get()->map(fn ($p) => self::purchase($p))->values());
    }

    public function purchasesStore(Request $request): JsonResponse
    {
        [$errors, $attrs, $lines] = $this->validatePurchase($request, null);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $p = DB::transaction(function () use ($request, $attrs, $lines) {
            $p = PurchaseInvoice::create($attrs + ['created_by_id' => $request->user()?->id]);
            $this->writeLines($p, $lines);

            return $p;
        });
        $this->audit->log($request, 'purchase_save', $p, $p->number, null, $this->purchaseSnapshot($p), objectType: 'purchaseinvoice');

        return response()->json($this->freshPurchase($p->id), 201);
    }

    public function purchaseShow(PurchaseInvoice $purchase): JsonResponse
    {
        return response()->json(self::purchase($purchase));
    }

    public function purchaseUpdate(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        if ($purchase->status !== 'draft') {
            return $this->err($request, 'فاتورة الشراء اتقفلت للتعديل بعد الاستلام. لو فيه مشكلة سجّل مرتجع للمورد.',
                'A purchase invoice is locked for editing once received. If something is wrong, record a supplier return.');
        }
        [$errors, $attrs, $lines] = $this->validatePurchase($request, $purchase);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $before = $this->purchaseSnapshot($purchase);
        DB::transaction(function () use ($purchase, $attrs, $lines) {
            $purchase->fill($attrs)->save();
            if ($lines !== null) {
                $this->writeLines($purchase, $lines);
            }
        });
        $this->audit->log($request, 'purchase_save', $purchase, $purchase->number, $before,
            $this->purchaseSnapshot($purchase), objectType: 'purchaseinvoice');

        return response()->json($this->freshPurchase($purchase->id));
    }

    public function purchaseDestroy(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        if ($purchase->status === 'received') {
            return $this->err($request, 'الفاتورة اتستلمت ومينفعش تتحذف. سجّل مرتجع للمورد.',
                'The invoice was received and cannot be deleted. Record a supplier return.');
        }
        $this->audit->log($request, 'delete', $purchase, $purchase->number, $this->purchaseSnapshot($purchase), objectType: 'purchaseinvoice');
        $purchase->delete();

        return response()->json(null, 204);
    }

    /** استلام الفاتورة: المخزن بيزيد بحركة إضافة لكل صنف، وسعر التكلفة بيتحدّث بمتوسط مرجّح. */
    public function purchaseReceive(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        $res = DB::transaction(function () use ($request, $purchase) {
            $purchase = PurchaseInvoice::lockForUpdate()->find($purchase->id);
            if ($purchase->status !== 'draft') {
                return $this->err($request, 'الفاتورة دي اتستلمت أو اتلغت قبل كده.', 'This invoice was already received or cancelled.');
            }
            $lines = $purchase->lines()->get();
            if ($lines->isEmpty()) {
                return $this->err($request, 'الفاتورة من غير أصناف.', 'The invoice has no lines.');
            }
            foreach ($lines as $ln) {
                $part = Part::lockForUpdate()->find($ln->part_id);
                $before = ['stock_qty' => $part->stock_qty, 'cost_price' => Money::fmt($part->cost_price)];
                $onHand = max($part->stock_qty, 0);
                $newTotal = $onHand + $ln->quantity;
                $avg = round(($onHand * (float) ($part->cost_price ?? 0) + $ln->quantity * (float) $ln->unit_cost) / $newTotal, 2);
                $part->stock_qty += $ln->quantity;
                $part->cost_price = $avg;
                $part->save();
                $reason = "استلام فاتورة شراء {$purchase->number}";
                StockMovement::create(['part_id' => $part->id, 'kind' => 'in', 'quantity' => $ln->quantity,
                    'reason' => $reason, 'purchase_invoice_id' => $purchase->id]);
                $this->audit->log($request, 'stock_change', $part, $part->name_ar, $before,
                    ['stock_qty' => $part->stock_qty, 'cost_price' => Money::fmt($part->cost_price), 'kind' => 'in',
                        'quantity' => $ln->quantity, 'reason' => $reason]);
            }
            $purchase->status = 'received';
            $purchase->received_at = now();
            $purchase->save();
            $this->audit->log($request, 'purchase_receive', $purchase, $purchase->number, ['status' => 'draft'],
                ['status' => 'received', 'total' => $purchase->load('lines')->total], objectType: 'purchaseinvoice');

            return null;
        });

        return $res ?? response()->json($this->freshPurchase($purchase->id));
    }

    public function purchaseCancel(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        if ($purchase->status !== 'draft') {
            return $this->err($request, 'الإلغاء للمسودة بس. الفاتورة المستلمة بتتعالج بمرتجع للمورد.',
                'Only a draft can be cancelled. A received invoice is handled with a supplier return.');
        }
        $purchase->status = 'cancelled';
        $purchase->save();
        $this->audit->log($request, 'purchase_save', $purchase, $purchase->number, ['status' => 'draft'],
            ['status' => 'cancelled'], objectType: 'purchaseinvoice');

        return response()->json($this->freshPurchase($purchase->id));
    }

    public function purchasePay(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        $res = DB::transaction(function () use ($request, $purchase) {
            $purchase = PurchaseInvoice::lockForUpdate()->find($purchase->id);
            if ($purchase->status !== 'received') {
                return $this->err($request, 'الدفع بيتسجل بعد استلام الفاتورة.', 'Payments are recorded after the invoice is received.');
            }
            $balance = (float) $purchase->balance;
            if ($balance <= 0) {
                return $this->err($request, 'الفاتورة دي مسددة بالكامل.', 'This invoice is already fully paid.');
            }
            $raw = $request->input('amount');
            $amount = ($raw === null || $raw === '') ? $balance : $this->parseAmount($raw);
            if ($amount === null || $amount <= 0) {
                return $this->err($request, 'المبلغ لازم يكون رقم أكبر من صفر.', 'The amount must be a number greater than zero.');
            }
            $bal = Money::fmt($balance);
            if (round($amount, 2) > round($balance, 2)) {
                return $this->err($request, "المبلغ أكبر من المتبقي للمورد ({$bal}).",
                    "The amount is more than the balance owed to the supplier ({$bal}).");
            }
            $method = $request->input('method') ?: 'cash';
            if (! array_key_exists($method, self::PAY_METHODS)) {
                return $this->err($request, 'طريقة الدفع غير صحيحة.', 'Invalid payment method.');
            }
            $paidAt = $this->parseDate((string) ($request->input('paid_at') ?? '')) ?? Carbon::today();
            $pay = SupplierPayment::create([
                'supplier_id' => $purchase->supplier_id, 'purchase_invoice_id' => $purchase->id, 'amount' => $amount,
                'method' => $method, 'paid_at' => $paidAt->toDateString(),
                'note' => mb_substr((string) ($request->input('note') ?? ''), 0, 200),
                'created_by_id' => $request->user()?->id,
            ]);
            $this->audit->log($request, 'supplier_payment', $purchase, $purchase->number, ['balance' => $bal],
                ['balance' => Money::sub($balance, $amount), 'payment' => Money::fmt($amount), 'method' => $method,
                    'payment_id' => $pay->id], objectType: 'purchaseinvoice');

            return null;
        });

        return $res ?? response()->json($this->freshPurchase($purchase->id));
    }

    /** مرتجع للمورد: بينقص المخزن (بحركة صرف) وبينقص اللي علينا للمورد. */
    public function purchaseReturn(Request $request, PurchaseInvoice $purchase): JsonResponse
    {
        $res = DB::transaction(function () use ($request, $purchase) {
            $purchase = PurchaseInvoice::with('supplier')->lockForUpdate()->find($purchase->id);
            if ($purchase->status !== 'received') {
                return $this->err($request, 'المرتجع بيتسجل على فاتورة مستلمة.', 'A return is recorded on a received invoice.');
            }
            $line = $purchase->lines()->with(['part', 'returns'])->where('id', (int) $request->input('line'))->first();
            if ($line === null) {
                return $this->err($request, 'الصنف ده مش في الفاتورة.', 'That item is not on the invoice.');
            }
            $rawQty = $request->input('quantity');
            if ($rawQty !== null && $rawQty !== '' && ! preg_match('/^-?\d+$/', (string) $rawQty)) {
                return $this->err($request, 'الكمية غير صحيحة.', 'Invalid quantity.');
            }
            $qty = (int) ($rawQty ?: 0);
            if ($qty <= 0) {
                return $this->err($request, 'الكمية لازم تكون أكبر من صفر.', 'The quantity must be greater than zero.');
            }
            $left = $line->quantity - $line->returned_qty;
            if ($qty > $left) {
                return $this->err($request, "المتاح للإرجاع من الصنف ده {$left} فقط.", "Only {$left} of that item can be returned.");
            }
            $part = Part::lockForUpdate()->find($line->part_id);
            if ($part->stock_qty < $qty) {
                return $this->err($request, "رصيد المخزن {$part->stock_qty} بس، مينفعش نرجّع {$qty}.",
                    "Stock is only {$part->stock_qty}, so {$qty} cannot be returned.");
            }
            $before = ['stock_qty' => $part->stock_qty];
            $part->stock_qty -= $qty;
            $part->save();
            $reason = mb_substr((string) ($request->input('reason') ?? ''), 0, 200);
            $returnedAt = $this->parseDate((string) ($request->input('returned_at') ?? '')) ?? Carbon::today();
            $ret = SupplierReturn::create([
                'purchase_invoice_id' => $purchase->id, 'purchase_line_id' => $line->id, 'quantity' => $qty,
                'unit_cost' => $line->unit_cost, 'reason' => $reason, 'returned_at' => $returnedAt->toDateString(),
                'created_by_id' => $request->user()?->id,
            ]);
            StockMovement::create(['part_id' => $part->id, 'kind' => 'out', 'quantity' => $qty,
                'reason' => "مرتجع للمورد {$purchase->supplier->name} - {$purchase->number}", 'purchase_invoice_id' => $purchase->id]);
            $this->audit->log($request, 'stock_change', $part, $part->name_ar, $before,
                ['stock_qty' => $part->stock_qty, 'kind' => 'out', 'quantity' => $qty, 'reason' => "مرتجع للمورد {$purchase->number}"]);
            $this->audit->log($request, 'supplier_return', $purchase, $purchase->number, null,
                ['part' => $part->name_ar, 'quantity' => $qty, 'amount' => $ret->total, 'reason' => $reason,
                    'return_id' => $ret->id], objectType: 'purchaseinvoice');

            return null;
        });

        return $res ?? response()->json($this->freshPurchase($purchase->id));
    }

    // ---------------------------------------------------------------- financial reports

    private function range(Request $request, int $defaultDays = 30): array
    {
        $today = Carbon::today();
        $from = $this->parseDate($request->query('from')) ?? $today->copy()->subDays($defaultDays - 1);
        $to = $this->parseDate($request->query('to')) ?? $today->copy();

        return [$from, $to];
    }

    private static function woQuery()
    {
        return WorkOrder::with(['customer', 'vehicle', 'items', 'partUsages.part', 'expenses']);
    }

    public static function woFinancials(WorkOrder $wo): array
    {
        $labor = $wo->items->sum(fn ($i) => (float) $i->total);
        $active = $wo->partUsages->whereNull('returned_at');
        $parts = $active->sum(fn ($u) => (float) $u->total);
        $revenue = round($labor + $parts - (float) $wo->discount, 2);
        $partsCost = round($active->sum(fn ($u) => (float) $u->cost_total), 2);
        $linked = round($wo->expenses->sum(fn ($e) => (float) $e->amount), 2);

        return ['revenue' => $revenue, 'parts_cost' => $partsCost, 'linked_expenses' => $linked,
            'net_profit' => round($revenue - $partsCost - $linked, 2)];
    }

    private static function moneyMap(array $f): array
    {
        return array_map(fn ($v) => Money::fmt($v), $f);
    }

    private function buildReport(Carbon $from, Carbon $to, string $granularity): array
    {
        $start = $from->copy()->startOfDay();
        $end = $to->copy()->addDay()->startOfDay();
        $key = fn (Carbon $d) => $granularity === 'day' ? $d->format('Y-m-d') : $d->format('Y-m');
        $rows = [];
        $add = function (string $k, string $field, float $v) use (&$rows) {
            $rows[$k][$field] = ($rows[$k][$field] ?? 0) + $v;
        };

        $closed = self::woQuery()->whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->where('closed_at', '>=', $start)->where('closed_at', '<', $end)->get();
        foreach ($closed as $wo) {
            $f = self::woFinancials($wo);
            $k = $key($wo->closed_at->copy()->setTimezone(config('app.timezone')));
            $add($k, 'revenue', $f['revenue']);
            $add($k, 'parts_cost', $f['parts_cost']);
        }

        // البيع المباشر (من غير أمر شغل): إيراد وتكلفة قطع بتاريخ الفاتورة
        foreach (Invoice::salesBetween($from->toDateString(), $to->toDateString()) as $sale) {
            $add($key($sale->issued_at), 'revenue', (float) $sale->net_sale);
            $add($key($sale->issued_at), 'parts_cost', $sale->lines->sum(fn ($l) => (float) $l->cost_total));
        }

        $issued = Invoice::with('lines')->whereBetween('issued_at', [$from->toDateString(), $to->toDateString()])
            ->whereNotIn('status', ['draft', 'void'])->get();
        foreach ($issued as $inv) {
            $add($key($inv->issued_at), 'invoiced', (float) $inv->total);
        }

        $byMethod = [];
        foreach (InvoicePayment::where('paid_at', '>=', $start)->where('paid_at', '<', $end)->get() as $p) {
            $add($key($p->paid_at->copy()->setTimezone(config('app.timezone'))), 'collected', (float) $p->amount);
            $byMethod[$p->method] = ($byMethod[$p->method] ?? 0) + (float) $p->amount;
        }

        $expByCat = [];
        $linkedTotal = $generalTotal = 0.0;
        foreach (Expense::with('category')->whereBetween('date', [$from->toDateString(), $to->toDateString()])->get() as $e) {
            $amt = (float) $e->amount;
            $add($key($e->date), 'expenses', $amt);
            $expByCat[$e->category->name] = ($expByCat[$e->category->name] ?? 0) + $amt;
            if ($e->work_order_id) {
                $linkedTotal += $amt;
            } else {
                $generalTotal += $amt;
            }
        }

        $purchasesTotal = 0.0;
        foreach (PurchaseInvoice::with('lines')->where('status', 'received')
            ->where('received_at', '>=', $start)->where('received_at', '<', $end)->get() as $p) {
            $purchasesTotal += (float) $p->total;
            $add($key($p->received_at->copy()->setTimezone(config('app.timezone'))), 'purchases', (float) $p->total);
        }
        $supPay = 0.0;
        foreach (SupplierPayment::whereBetween('paid_at', [$from->toDateString(), $to->toDateString()])->get() as $sp) {
            $add($key($sp->paid_at), 'supplier_payments', (float) $sp->amount);
            $supPay += (float) $sp->amount;
        }
        $returnsTotal = SupplierReturn::whereBetween('returned_at', [$from->toDateString(), $to->toDateString()])->get()
            ->sum(fn ($r) => (float) $r->total);

        $totals = [];
        foreach ($rows as $r) {
            foreach ($r as $k => $v) {
                $totals[$k] = ($totals[$k] ?? 0) + $v;
            }
        }
        $revenue = $totals['revenue'] ?? 0;
        $partsCost = $totals['parts_cost'] ?? 0;
        $expenses = $totals['expenses'] ?? 0;
        $collected = $totals['collected'] ?? 0;

        $openInvoices = Invoice::with('lines')->whereNotIn('status', ['draft', 'void', 'paid'])->get();
        $today = Carbon::today()->toDateString();
        $receivables = $overdue = 0.0;
        foreach ($openInvoices as $i) {
            $bal = (float) $i->balance;
            if ($bal > 0) {
                $receivables += $bal;
                if ($i->due_at && $i->due_at->toDateString() < $today) {
                    $overdue += $bal;
                }
            }
        }
        $owed = Supplier::all()->sum(fn ($s) => (float) $s->balance());

        ksort($rows);
        arsort($expByCat);
        ksort($byMethod);
        $fields = ['revenue', 'invoiced', 'collected', 'parts_cost', 'expenses', 'net_profit', 'purchases', 'supplier_payments'];

        return [
            'from' => $from->toDateString(), 'to' => $to->toDateString(), 'granularity' => $granularity,
            'revenue' => Money::fmt($revenue),
            'invoiced' => Money::fmt($totals['invoiced'] ?? 0),
            'collected' => Money::fmt($collected),
            'receivables' => Money::fmt($receivables),
            'receivables_overdue' => Money::fmt($overdue),
            'parts_cost' => Money::fmt($partsCost),
            'gross_profit' => Money::fmt($revenue - $partsCost),
            'expenses_total' => Money::fmt($expenses),
            'expenses_linked' => Money::fmt($linkedTotal),
            'expenses_general' => Money::fmt($generalTotal),
            'net_profit' => Money::fmt($revenue - $partsCost - $expenses),
            'purchases_received' => Money::fmt($purchasesTotal),
            'supplier_returns' => Money::fmt($returnsTotal),
            'supplier_payments' => Money::fmt($supPay),
            'supplier_balance_owed' => Money::fmt($owed),
            'cash_in' => Money::fmt($collected),
            'cash_out' => Money::fmt($expenses + $supPay),
            'cash_net' => Money::fmt($collected - $expenses - $supPay),
            'collected_by_method' => array_map(fn ($m, $v) => ['method' => $m, 'label' => self::PAY_METHODS[$m] ?? $m,
                'amount' => Money::fmt($v)], array_keys($byMethod), $byMethod),
            'expenses_by_category' => array_map(fn ($c, $v) => ['category' => $c, 'amount' => Money::fmt($v)],
                array_keys($expByCat), $expByCat),
            'rows' => array_map(function ($k, $r) use ($fields) {
                $r['net_profit'] = ($r['revenue'] ?? 0) - ($r['parts_cost'] ?? 0) - ($r['expenses'] ?? 0);
                $out = ['period' => (string) $k];
                foreach ($fields as $f) {
                    $out[$f] = Money::fmt($r[$f] ?? 0);
                }

                return $out;
            }, array_keys($rows), $rows),
            'closed_orders' => $closed->count(),
        ];
    }

    /** تقرير مالي يومي أو شهري. الإيراد = أوامر شغل مقفولة + بيع مباشر، والمحصّل = الدفعات الفعلية. */
    public function report(Request $request): JsonResponse
    {
        $granularity = (string) $request->query('granularity', 'day');
        if (! in_array($granularity, ['day', 'month'], true)) {
            return $this->err($request, 'التجميع لازم يكون day أو month', 'Grouping must be day or month');
        }
        [$from, $to] = $this->range($request, 30);
        if ($month = $request->query('month')) {
            if (! preg_match('/^(\d{4})-(\d{1,2})$/', (string) $month, $m) || (int) $m[2] < 1 || (int) $m[2] > 12) {
                return $this->err($request, 'الشهر لازم يكون بالشكل YYYY-MM', 'The month must be in YYYY-MM format');
            }
            $from = Carbon::create((int) $m[1], (int) $m[2], 1)->startOfDay();
            $to = $from->copy()->endOfMonth()->startOfDay();
            $granularity = 'day';
        }
        if ($from->gt($to)) {
            return $this->err($request, 'تاريخ البداية بعد النهاية', 'The start date is after the end date');
        }
        if ($from->diffInDays($to) > 800) {
            return $this->err($request, 'الفترة طويلة أوي', 'The range is too long');
        }

        return response()->json($this->buildReport($from, $to, $granularity));
    }

    /** ربح كل أمر شغل مقفول في الفترة: إيراد - تكلفة قطع - مصروفات مرتبطة. */
    public function workOrderProfits(Request $request): JsonResponse
    {
        [$from, $to] = $this->range($request, 30);
        $out = [];
        $orders = self::woQuery()->whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->where('closed_at', '>=', $from->copy()->startOfDay())->where('closed_at', '<', $to->copy()->addDay()->startOfDay())
            ->orderByDesc('closed_at')->get();
        $total = 0.0;
        foreach ($orders as $wo) {
            $f = self::woFinancials($wo);
            $total += $f['net_profit'];
            $out[] = ['id' => $wo->id, 'number' => $wo->number, 'customer' => $wo->customer?->name,
                'vehicle' => $wo->vehicle?->label ?? '', 'closed_at' => $wo->closed_at?->toIso8601String()] + self::moneyMap($f);
        }

        return response()->json(['from' => $from->toDateString(), 'to' => $to->toDateString(), 'orders' => $out,
            'net_profit_total' => Money::fmt($total)]);
    }

    public function workOrderProfit(Request $request, int $workOrder): JsonResponse
    {
        if (! $this->canSeeMoney($request)) {
            return $this->adminOnly();
        }
        $wo = self::woQuery()->findOrFail($workOrder);
        $f = self::woFinancials($wo);

        return response()->json(['id' => $wo->id, 'number' => $wo->number, 'status' => $wo->status] + self::moneyMap($f) + [
            'expenses' => $wo->expenses->map(fn ($e) => ['id' => $e->id, 'date' => $e->date?->format('Y-m-d'),
                'amount' => Money::fmt($e->amount), 'description' => $e->description])->values(),
        ]);
    }
}
