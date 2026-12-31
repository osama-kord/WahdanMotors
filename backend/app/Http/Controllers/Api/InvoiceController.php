<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoiceLine;
use App\Models\InvoicePayment;
use App\Models\Part;
use App\Models\StockMovement;
use App\Services\AuditLogger;
use App\Support\Money;
use App\Support\Serializers;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

class InvoiceController extends Controller
{
    /** عميل البيع من غير بيانات: زبون خد القطعة ومشي */
    private const WALK_IN = 'زبون نقدي';

    public function __construct(private AuditLogger $audit)
    {
    }

    private function tr(Request $request, string $ar, string $en): string
    {
        return UiLang::lang($request) === 'en' ? $en : $ar;
    }

    private function lockedMessage(Request $request): string
    {
        return $this->tr($request,
            'بنود الفاتورة اتقفلت بعد ما اتعلّمت مرسلة أو مدفوعة أو ملغية. لو لازم تعدّل، رجّعها مسودة الأول (لو مفيش دفعات عليها).',
            'The invoice lines are locked once it is marked sent, paid or void. If you must change it, set it back to draft first (when no payments are recorded on it).');
    }

    private function normalizedData(Request $request): array
    {
        $data = $request->all();
        foreach (['customer' => 'customer_id', 'vehicle' => 'vehicle_id', 'work_order' => 'work_order_id'] as $alias => $field) {
            if (array_key_exists($alias, $data) && ! array_key_exists($field, $data)) {
                $data[$field] = $data[$alias];
            }
        }

        return $data;
    }

    public function index(Request $request): JsonResponse
    {
        $query = Invoice::with(['customer', 'vehicle', 'workOrder', 'quotation', 'lines', 'payments'])
            ->orderByDesc('created_at')->orderByDesc('id');
        $status = $request->query('status');
        if (in_array($status, Invoice::STATUSES, true)) {
            $query->where('status', $status);
        }
        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('number', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"));
            });
        }

        return response()->json($query->get()->map(fn ($i) => Serializers::invoice($i))->values());
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->has('lines')) {
            return $this->storeSale($request);
        }

        $validator = Validator::make($this->normalizedData($request), [
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'vehicle_id' => ['nullable', 'integer', 'exists:vehicles,id'],
            'work_order_id' => ['nullable', 'integer', 'exists:work_orders,id'],
            'issued_at' => ['nullable', 'date'],
            'due_at' => ['nullable', 'date'],
            'status' => ['nullable', 'string', 'in:'.implode(',', Invoice::STATUSES)],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();
        $invoice = Invoice::create([
            'customer_id' => $v['customer_id'],
            'vehicle_id' => $v['vehicle_id'] ?? null,
            'work_order_id' => $v['work_order_id'] ?? null,
            'issued_at' => $v['issued_at'] ?? null,
            'due_at' => $v['due_at'] ?? null,
            'status' => $v['status'] ?? 'draft',
            'tax_rate' => $v['tax_rate'] ?? 0,
            'discount' => $v['discount'] ?? 0,
            'notes' => $v['notes'] ?? '',
        ]);
        $this->audit->log($request, 'invoice_create', $invoice, trim($invoice->number.' · '.($invoice->customer?->name ?? '')),
            null, ['status' => $invoice->status]);

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])), 201);
    }

    /**
     * بيع مباشر من غير أمر شغل: الفاتورة والخصم من المخزن والدفع في خطوة واحدة،
     * ولو أي جزء فشل (رصيد مش كفاية مثلًا) مفيش حاجة بتتسجل.
     */
    private function storeSale(Request $request): JsonResponse
    {
        $validator = Validator::make($this->normalizedData($request), [
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string'],
            'payment_method' => ['nullable', 'string', 'in:'.implode(',', InvoicePayment::METHODS)],
            'lines' => ['required', 'array', 'min:1', 'max:100'],
            'lines.*' => ['array'],
        ], ['lines.*' => $this->tr($request, 'ضيف قطعة أو بند واحد على الأقل', 'Add at least one part or line')]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        // validated() بيسيب مفاتيح العناصر اللي ليها قواعد بس، فالبنود بتتقرا من الطلب وبتتراجع في saleLine
        $lines = array_values($request->input('lines'));

        try {
            $invoice = DB::transaction(function () use ($request, $v, $lines) {
                $customerId = $v['customer_id'] ?? Customer::firstOrCreate(['name' => self::WALK_IN, 'phone' => ''])->id;
                $invoice = Invoice::create([
                    'direct_sale' => true,
                    'customer_id' => $customerId,
                    'status' => Invoice::STATUS_SENT,
                    'tax_rate' => $v['tax_rate'] ?? 0,
                    'discount' => $v['discount'] ?? 0,
                    'notes' => $v['notes'] ?? '',
                ]);
                foreach ($lines as $line) {
                    $this->saleLine($request, $invoice, $line);
                }
                $total = $invoice->total;
                if ((float) $total < 0) {
                    throw ValidationException::withMessages(['discount' => $this->tr($request,
                        'الخصم أكبر من إجمالي الفاتورة', 'The discount is more than the invoice total')]);
                }
                $this->audit->log($request, 'invoice_create', $invoice, "{$invoice->number} · {$invoice->customer->name}",
                    null, ['total' => $total]);

                if (! empty($v['payment_method']) && (float) $total > 0) {
                    InvoicePayment::create(['invoice_id' => $invoice->id, 'amount' => $total, 'method' => $v['payment_method']]);
                    $invoice->recalcAmountPaid();
                    $this->audit->log($request, 'payment_create', $invoice, $invoice->number,
                        ['amount_paid' => '0.00', 'status' => Invoice::STATUS_SENT],
                        ['amount_paid' => Money::fmt($invoice->amount_paid), 'status' => $invoice->status,
                            'payment' => $total, 'method' => $v['payment_method']]);
                }

                return $invoice;
            });
        } catch (ValidationException $e) {
            return response()->json($e->errors(), 400);
        }

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])), 201);
    }

    /** بند بيع مباشر: قطعة من المخزن (part)، أو بند مكتوب (description). */
    private function saleLine(Request $request, Invoice $invoice, array $data): InvoiceLine
    {
        $isPart = ! empty($data['part']);
        $v = Validator::make($data, [
            'part' => ['nullable', 'integer', 'exists:parts,id'],
            'description' => [$isPart ? 'nullable' : 'required', 'string', 'max:200'],
            // القطع بالعدد الصحيح زي المخزن
            'quantity' => $isPart ? ['nullable', 'integer', 'min:1'] : ['nullable', 'numeric', 'gt:0'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
        ], [
            'description.required' => $this->tr($request, 'اختار القطعة أو اكتب وصف البند', 'Pick a part or describe the line'),
            'quantity.*' => $this->tr($request, 'الكمية غير صحيحة', 'Invalid quantity'),
            'unit_price.*' => $this->tr($request, 'السعر غير صحيح', 'Invalid price'),
        ])->validate();
        $qty = $v['quantity'] ?? 1;

        if (! $isPart) {
            return InvoiceLine::create(['invoice_id' => $invoice->id, 'description' => $v['description'],
                'quantity' => $qty, 'unit_price' => $v['unit_price'] ?? 0]);
        }

        $part = Part::lockForUpdate()->findOrFail($v['part']);
        if ($part->stock_qty < $qty) {
            throw ValidationException::withMessages(['quantity' => $this->tr($request,
                "{$part->name_ar}: الرصيد المتاح {$part->stock_qty} فقط",
                "{$part->name_ar}: only {$part->stock_qty} left in stock")]);
        }
        $line = InvoiceLine::create([
            'invoice_id' => $invoice->id,
            'part_id' => $part->id,
            'description' => mb_substr("{$part->name_ar} ({$part->code})", 0, 200),
            'quantity' => $qty,
            'unit_price' => $v['unit_price'] ?? $part->sale_price,
            // تكلفة وقت البيع، عشان الربح ميتغيرش لو سعر الشراء اتغير بعدين
            'unit_cost' => $part->cost_price,
        ]);
        $this->moveStock($request, $part, 'out', (int) $qty, "بيع مباشر {$invoice->number}");

        return $line;
    }

    private function moveStock(Request $request, Part $part, string $kind, int $qty, string $reason): void
    {
        $before = $part->stock_qty;
        $part->stock_qty += $kind === 'in' ? $qty : -$qty;
        $part->save();
        StockMovement::create(['part_id' => $part->id, 'kind' => $kind, 'quantity' => $qty, 'reason' => $reason]);
        $this->audit->log($request, 'stock_change', $part, $part->name_ar, ['stock_qty' => $before],
            ['stock_qty' => $part->stock_qty, 'kind' => $kind, 'quantity' => $qty, 'reason' => $reason]);
    }

    private function returnToStock(Request $request, Invoice $invoice, InvoiceLine $line): void
    {
        if ($line->part_id) {
            $this->moveStock($request, Part::lockForUpdate()->findOrFail($line->part_id), 'in',
                (int) $line->quantity, "إرجاع من بيع مباشر {$invoice->number}");
        }
    }

    public function show(Invoice $invoice): JsonResponse
    {
        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])));
    }

    public function update(Request $request, Invoice $invoice): JsonResponse
    {
        $data = $this->normalizedData($request);
        if (array_key_exists('amount_paid', $data)) {
            return response()->json(['detail' => $this->tr($request,
                'المدفوع بيتحسب من الدفعات المسجلة على الفاتورة، فمينفعش يتكتب هنا. سجّل دفعة من زرار "تسجيل دفع".',
                'The paid amount comes from the payments recorded on the invoice, so it cannot be typed here. Record a payment with the "Record payment" button.')], 400);
        }

        if ($invoice->status !== Invoice::STATUS_DRAFT
            && array_intersect(array_keys($data), ['tax_rate', 'discount', 'customer_id', 'vehicle_id', 'work_order_id'])) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }

        $newStatus = $data['status'] ?? null;
        if ($invoice->direct_sale && ! empty($data['work_order_id'])) {
            return response()->json(['detail' => $this->tr($request,
                'دي فاتورة بيع مباشر، فمينفعش تتربط بأمر شغل.',
                'This is a direct sale invoice, so it cannot be linked to a work order.')], 400);
        }
        // الإلغاء رجّع القطع للمخزن، فالفاتورة مينفعش ترجع تشتغل من غير ما تتخصم تاني
        if ($invoice->direct_sale && $invoice->status === Invoice::STATUS_VOID && $newStatus !== null && $newStatus !== Invoice::STATUS_VOID) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة اتلغت وقطعها رجعت المخزن. اعمل فاتورة جديدة.',
                'This invoice was voided and its parts went back to stock. Create a new invoice.')], 400);
        }
        if ($newStatus === Invoice::STATUS_SENT && ! $invoice->lines()->exists()) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة فاضية. ضيف بند واحد على الأقل قبل ما تعلّمها مرسلة.',
                'The invoice is empty. Add at least one line before marking it sent.')], 400);
        }
        if (in_array($newStatus, [Invoice::STATUS_VOID, Invoice::STATUS_DRAFT], true)
            && (float) $invoice->recordedPayments() > 0) {
            $msg = $newStatus === Invoice::STATUS_VOID
                ? $this->tr($request, 'الفاتورة دي عليها دفعات مسجلة، فمينفعش تتلغي.', 'This invoice has recorded payments, so it cannot be voided.')
                : $this->tr($request, 'الفاتورة دي عليها دفعات مسجلة، فمينفعش ترجع مسودة.', 'This invoice has recorded payments, so it cannot go back to draft.');

            return response()->json(['detail' => $msg], 400);
        }
        if ($newStatus === Invoice::STATUS_DRAFT
            && in_array($invoice->status, [Invoice::STATUS_PAID, Invoice::STATUS_VOID], true)) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة المدفوعة أو الملغية مينفعش ترجع مسودة.',
                'A paid or void invoice cannot go back to draft.')], 400);
        }
        if ($newStatus === Invoice::STATUS_PAID) {
            $recorded = $invoice->recordedPayments();
            if ((float) $recorded < (float) $invoice->total) {
                return response()->json(['status' => [$this->tr($request,
                    "الفاتورة مابقتش مدفوعة من غير دفعات مسجلة. سجّل الدفعة الأول (المسجل {$recorded} من {$invoice->total}).",
                    "The invoice cannot be paid without recorded payments. Record the payment first ({$recorded} of {$invoice->total} recorded).")]], 400);
            }
        }

        $validator = Validator::make($data, [
            'customer_id' => ['sometimes', 'integer', 'exists:customers,id'],
            'vehicle_id' => ['sometimes', 'nullable', 'integer', 'exists:vehicles,id'],
            'work_order_id' => ['sometimes', 'nullable', 'integer', 'exists:work_orders,id'],
            'issued_at' => ['sometimes', 'nullable', 'date'],
            'due_at' => ['sometimes', 'nullable', 'date'],
            'status' => ['sometimes', 'string', 'in:'.implode(',', Invoice::STATUSES)],
            'tax_rate' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100'],
            'discount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        // اللي المستخدم بعته بس (مش اللي بيتملى أوتوماتيك زي تاريخ الإصدار)
        $tracked = array_values(array_intersect(
            ['status', 'issued_at', 'due_at', 'tax_rate', 'discount', 'notes', 'customer_id', 'vehicle_id', 'work_order_id'],
            array_keys($validator->validated())));
        $old = $invoice->only($tracked);
        $defaults = ['notes' => '', 'tax_rate' => 0, 'discount' => 0];
        $invoice->fill(collect($validator->validated())->map(fn ($v, $k) => $v ?? $defaults[$k] ?? null)->all());
        // إجمالي بالسالب بيبوّظ المديونيات والتقارير
        if (($invoice->isDirty('discount') || $newStatus === Invoice::STATUS_SENT) && (float) $invoice->total < 0) {
            return response()->json(['discount' => [$this->tr($request,
                'الخصم أكبر من إجمالي الفاتورة', 'The discount is larger than the invoice total')]], 400);
        }
        $voided = $invoice->direct_sale && $invoice->isDirty('status') && $invoice->status === Invoice::STATUS_VOID;
        DB::transaction(function () use ($request, $invoice, $voided) {
            $invoice->save();
            if ($voided) {
                foreach ($invoice->lines()->get() as $line) {
                    $this->returnToStock($request, $invoice, $line);
                }
            }
        });

        $changed = array_keys(array_intersect_key($invoice->getChanges(), array_flip($tracked)));
        if (in_array('status', $changed, true)) {
            $this->audit->log($request, 'invoice_status', $invoice, $invoice->number,
                ['status' => $old['status']], ['status' => $invoice->status]);
        }
        $edits = array_values(array_diff($changed, ['status']));
        if ($edits) {
            $fmt = fn ($vals) => array_map(fn ($x) => $x instanceof \DateTimeInterface ? $x->format('Y-m-d') : $x, $vals);
            $this->audit->log($request, 'invoice_edit', $invoice, $invoice->number,
                $fmt(array_intersect_key($old, array_flip($edits))), $fmt($invoice->only($edits)));
        }

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])));
    }

    public function linesIndex(Invoice $invoice): JsonResponse
    {
        return response()->json($invoice->lines()->get()
            ->map(fn ($l) => Serializers::invoiceLine($l))->values());
    }

    public function linesStore(Request $request, Invoice $invoice): JsonResponse
    {
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        if ($invoice->direct_sale) {
            try {
                $line = DB::transaction(fn () => $this->saleLine($request, $invoice, $request->all()));
            } catch (ValidationException $e) {
                return response()->json($e->errors(), 400);
            }
            $this->audit->log($request, 'invoice_edit', $invoice, "{$invoice->number}: إضافة بند {$line->description}",
                null, ['quantity' => Money::fmt($line->quantity), 'unit_price' => Money::fmt($line->unit_price)]);

            return response()->json(Serializers::invoiceLine($line), 201);
        }

        $validator = Validator::make($request->all(), [
            'description' => ['required', 'string', 'max:200'],
            'quantity' => ['nullable', 'numeric', 'gt:0'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();

        $line = InvoiceLine::create([
            'invoice_id' => $invoice->id,
            'description' => $v['description'],
            'quantity' => $v['quantity'] ?? 1,
            'unit_price' => $v['unit_price'] ?? 0,
        ]);
        $this->audit->log($request, 'invoice_edit', $invoice, "{$invoice->number}: إضافة بند {$line->description}",
            null, ['quantity' => Money::fmt($line->quantity), 'unit_price' => Money::fmt($line->unit_price)]);

        return response()->json(Serializers::invoiceLine($line), 201);
    }

    public function lineDestroy(Request $request, Invoice $invoice, int $line): JsonResponse
    {
        $row = InvoiceLine::where('id', $line)->where('invoice_id', $invoice->id)->firstOrFail();
        if ($invoice->status !== Invoice::STATUS_DRAFT) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        $label = "{$invoice->number}: {$row->description}";
        $before = ['label' => $label, 'quantity' => Money::fmt($row->quantity), 'unit_price' => Money::fmt($row->unit_price)];
        DB::transaction(function () use ($request, $invoice, $row) {
            $this->returnToStock($request, $invoice, $row);
            $row->delete();
        });
        $this->audit->log($request, 'delete', $row, $label, $before,
            objectType: 'invoiceline', objectId: $row->id);

        return response()->json(null, 204);
    }

    public function pay(Request $request, Invoice $invoice): JsonResponse
    {
        if ($invoice->status === Invoice::STATUS_VOID) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة دي ملغية، مينفعش يتسجل عليها دفع',
                'This invoice is void, so no payment can be recorded on it')], 400);
        }
        if ($invoice->status === Invoice::STATUS_DRAFT) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة لسه مسودة. علّمها مرسلة الأول وبعدها سجّل الدفع',
                'The invoice is still a draft. Mark it sent first, then record the payment')], 400);
        }

        $balance = $invoice->balance;
        if ((float) $balance <= 0) {
            return response()->json(['detail' => $this->tr($request,
                'الفاتورة مدفوعة بالكامل بالفعل',
                'The invoice is already fully paid')], 400);
        }

        $raw = $request->input('amount');
        if ($raw === null || $raw === '') {
            $amount = $balance;
        } elseif (! is_numeric($raw)) {
            return response()->json(['detail' => $this->tr($request, 'المبلغ غير صحيح', 'Invalid amount')], 400);
        } else {
            $amount = Money::fmt($raw);
        }
        if ((float) $amount <= 0) {
            return response()->json(['detail' => $this->tr($request,
                'المبلغ لازم يكون أكبر من صفر',
                'The amount must be greater than zero')], 400);
        }
        if ((float) $amount > (float) $balance) {
            return response()->json(['detail' => $this->tr($request,
                "المبلغ أكبر من المتبقي على الفاتورة ({$balance})",
                "The amount is more than the balance left on the invoice ({$balance})")], 400);
        }

        $method = (string) ($request->input('method') ?: 'cash');
        if (! in_array($method, InvoicePayment::METHODS, true)) {
            return response()->json(['detail' => $this->tr($request,
                'طريقة الدفع غير صحيحة', 'Invalid payment method')], 400);
        }

        $paidBefore = Money::fmt($invoice->amount_paid);
        $statusBefore = $invoice->status;
        InvoicePayment::create([
            'invoice_id' => $invoice->id,
            'amount' => $amount,
            'method' => $method,
            'note' => mb_substr((string) ($request->input('note') ?? ''), 0, 200),
        ]);
        $invoice->recalcAmountPaid();
        $this->audit->log($request, 'payment_create', $invoice, $invoice->number,
            ['amount_paid' => $paidBefore, 'status' => $statusBefore],
            ['amount_paid' => Money::fmt($invoice->amount_paid), 'status' => $invoice->status,
                'payment' => $amount, 'method' => $method]);

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])));
    }

    public function reversePayment(Request $request, Invoice $invoice, int $paymentId): JsonResponse
    {
        $payment = InvoicePayment::where('id', $paymentId)->where('invoice_id', $invoice->id)->firstOrFail();

        if ((float) $payment->amount <= 0 || $payment->reversal_of_id) {
            return response()->json(['detail' => $this->tr($request,
                'ده قيد عكسي بالفعل، مينفعش يتعكس.',
                'This is already a reversal entry, so it cannot be reversed.')], 400);
        }
        if ($payment->reversedBy()->exists()) {
            return response()->json(['detail' => $this->tr($request,
                'الدفعة دي اتعكست قبل كده.',
                'This payment was already reversed.')], 400);
        }

        $reason = mb_substr(trim((string) ($request->input('note') ?? '')), 0, 120);
        $note = "عكس دفعة #{$payment->id}".($reason !== '' ? ": {$reason}" : '');
        $paidBefore = Money::fmt($invoice->amount_paid);
        $statusBefore = $invoice->status;

        $reversal = DB::transaction(function () use ($request, $invoice, $payment, $note) {
            $reversal = InvoicePayment::create([
                'invoice_id' => $invoice->id,
                'amount' => Money::fmt(-(float) $payment->amount),
                'note' => $note,
                'method' => $payment->method,
                'reversal_of_id' => $payment->id,
            ]);
            $invoice->recalcAmountPaid();

            return $reversal;
        });

        $this->audit->log($request, 'payment_reverse', $invoice, $invoice->number,
            ['amount_paid' => $paidBefore, 'status' => $statusBefore,
                'payment_id' => $payment->id, 'payment_amount' => Money::fmt($payment->amount)],
            ['amount_paid' => Money::fmt($invoice->amount_paid), 'status' => $invoice->status,
                'reversal_id' => $reversal->id, 'note' => $note]);

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])));
    }

    /** لينك عام للعميل — قراءة فقط، من غير تسجيل دخول. */
    public function publicShow(string $token): JsonResponse
    {
        $invoice = Invoice::with(['customer', 'vehicle', 'workOrder'])->where('public_token', $token)->first();
        if ($invoice === null
            || $invoice->status === Invoice::STATUS_VOID
            || $invoice->status === Invoice::STATUS_DRAFT) {
            abort(404);
        }

        return response()->json([
            'number' => $invoice->number,
            'issued_at' => $invoice->issued_at?->format('Y-m-d'),
            'due_at' => $invoice->due_at?->format('Y-m-d'),
            'status' => $invoice->status,
            'status_label' => Invoice::STATUS_LABELS[$invoice->status] ?? $invoice->status,
            'customer_name' => $invoice->customer?->name,
            'customer_phone' => $invoice->customer?->phone,
            'vehicle_label' => $invoice->vehicle?->label ?? '', 'vehicle_plate' => $invoice->vehicle?->plate_number ?? '',
            'work_order_number' => $invoice->workOrder?->number ?? '',
            'lines' => $invoice->lines()->get()->map(fn ($l) => [
                'description' => $l->description,
                'quantity' => Money::fmt($l->quantity),
                'unit_price' => Money::fmt($l->unit_price),
                'total' => $l->total,
            ])->values(),
            'subtotal' => $invoice->subtotal,
            'tax_rate' => Money::fmt($invoice->tax_rate),
            'tax_amount' => $invoice->tax_amount,
            'discount' => Money::fmt($invoice->discount),
            'amount_paid' => Money::fmt($invoice->amount_paid),
            'total' => $invoice->total,
            'balance' => $invoice->balance,
            'notes' => $invoice->notes,
        ]);
    }
}
