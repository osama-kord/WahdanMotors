<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Invoice;
use App\Models\InvoiceLine;
use App\Models\Part;
use App\Models\PartUsage;
use App\Models\StockMovement;
use App\Models\Technician;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Models\WorkTask;
use App\Services\AuditLogger;
use App\Support\AddonsCatalog;
use App\Support\ImageUpload;
use App\Support\Money;
use App\Support\Serializers;
use App\Support\UiLang;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class WorkOrderController extends Controller
{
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
            'أمر الشغل ده اتسلّم للعميل، فبنوده وقطعه وإجمالياته اتقفلت. لو فيه تعديل لازم اعمل أمر شغل جديد.',
            'This work order was delivered to the customer, so its lines, parts and totals are locked. If something needs changing, create a new work order.');
    }

    private function needsApproval(Request $request, WorkOrder $order): ?JsonResponse
    {
        if (! AddonsCatalog::enabled('quotations')
            || ! $order->quotations()->where('status', '!=', 'superseded')->exists()) {
            return null;
        }

        return response()->json(['detail' => $this->tr($request,
            'أمر الشغل ده عليه مقايسة، ومينفعش يتضاف عليه شغل أو قطع من برّه المقايسة. اعمل نسخة جديدة من المقايسة، ضيف فيها البند، وخلّي العميل يوافق عليه وبعدها نفّذ البنود المعتمدة.',
            'This work order has a quotation, so work or parts cannot be added outside that quotation. Create a new version of the quotation, add the line to it, get the customer to approve it, then apply the approved lines.')], 400);
    }

    private function normalizedData(Request $request): array
    {
        $data = $request->all();
        foreach (['customer' => 'customer_id', 'vehicle' => 'vehicle_id', 'booking' => 'booking_id',
            'service' => 'service_id', 'part' => 'part_id', 'technician_ref' => 'technician_ref_id'] as $alias => $field) {
            if (array_key_exists($alias, $data) && ! array_key_exists($field, $data)) {
                $data[$field] = $data[$alias];
            }
        }

        return $data;
    }

    public function index(Request $request): JsonResponse
    {
        $query = WorkOrder::with([...WorkOrder::LIST_RELATIONS, 'invoices.lines'])->withCount('invoices')
            ->orderByDesc('opened_at')->orderByDesc('id');
        $status = $request->query('status');
        if (in_array($status, WorkOrder::STATUSES, true)) {
            $query->where('status', $status);
        }
        if ($request->query('open') === '1') {
            $query->whereNotIn('status', [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED]);
        }
        if ($customer = $request->query('customer')) {
            $query->where('customer_id', $customer);
        }
        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('number', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"))
                    ->orWhereHas('vehicle', fn ($v) => $v->where('plate_number', 'like', "%{$search}%"));
            });
        }

        return response()->json($query->get()->map(fn ($wo) => Serializers::workOrder($wo))->values());
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($this->normalizedData($request), [
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'vehicle_id' => ['nullable', 'integer', 'exists:vehicles,id'],
            'booking_id' => ['nullable', 'integer', 'exists:bookings,id'],
            'status' => ['nullable', 'string', 'in:'.implode(',', WorkOrder::STATUSES)],
            'technician' => ['nullable', 'string', 'max:80'],
            'technician_ref_id' => ['nullable', 'integer', 'exists:technicians,id'],
            'mileage_in' => ['nullable', 'integer', 'min:0'],
            'complaint' => ['nullable', 'string'],
            'diagnosis' => ['nullable', 'string'],
            'notes' => ['nullable', 'string'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
        ]);
        $errors = $validator->errors()->toArray();

        $status = $request->input('status', 'open');
        if (! $errors && ! in_array($status, WorkOrder::INITIAL_STATUSES, true)) {
            $errors['status'] = [$this->tr($request,
                'أمر الشغل الجديد لازم يبدأ «مسودة» أو «مفتوح».',
                'A new work order must start as “draft” or “open”.')];
        }
        if ($errors) {
            return response()->json($errors, 400);
        }

        $v = $validator->validated();
        // اختيار فني من السجل بيكتب اسمه في خانة الفني
        if (! empty($v['technician_ref_id'])) {
            $v['technician'] = Technician::find($v['technician_ref_id'])->name;
        }
        $order = new WorkOrder([
            'customer_id' => $v['customer_id'],
            'vehicle_id' => $v['vehicle_id'] ?? null,
            'booking_id' => $v['booking_id'] ?? null,
            'status' => $status,
            'technician' => $v['technician'] ?? '',
            'technician_ref_id' => $v['technician_ref_id'] ?? null,
            'mileage_in' => $v['mileage_in'] ?? null,
            'complaint' => $v['complaint'] ?? '',
            'diagnosis' => $v['diagnosis'] ?? '',
            'notes' => $v['notes'] ?? '',
            'discount' => $v['discount'] ?? 0,
            'tax_rate' => $v['tax_rate'] ?? 0,
        ]);

        try {
            $order->save();
        } catch (QueryException) {
            return response()->json(['booking_id' => [$this->tr($request,
                'الحجز ده مربوط بأمر شغل بالفعل.',
                'This booking already has a work order.')]], 400);
        }
        $this->audit->log($request, 'work_order_create', $order, trim($order->number.' · '.($order->customer?->name ?? '')),
            null, ['complaint' => $order->complaint, 'status' => $order->status]);

        return response()->json(Serializers::workOrder($order->load(['customer', 'vehicle'])), 201);
    }

    public function show(WorkOrder $workOrder): JsonResponse
    {
        return response()->json(Serializers::workOrder($workOrder->load(['customer', 'vehicle'])));
    }

    /** حالات ينفع فيها الحذف: لسه ما اتبدأش فيه شغل، أو اتلغى. */
    public const DELETABLE_STATUSES = [WorkOrder::STATUS_DRAFT, WorkOrder::STATUS_OPEN, WorkOrder::STATUS_CANCELLED];

    /**
     * حذف نهائي لأمر شغل اتعمل بالغلط (للأدمن بس). مسموح بس لو فاضي:
     * مفيهوش بنود ولا قطع ولا حركة مخزن ولا فاتورة ولا أي حاجة مربوطة بيه.
     * أي حاجة فيها شغل أو فلوس بتفضل بالإلغاء عشان الحسابات والمخزن.
     */
    public function destroy(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if (! in_array($workOrder->status, self::DELETABLE_STATUSES, true)) {
            return response()->json(['detail' => $this->tr($request,
                'أمر الشغل ده اتبدأ فيه الشغل، فمينفعش يتحذف. لو مش هيكمل، غيّر حالته لـ«ملغي».',
                'Work has started on this order, so it cannot be deleted. Set it to Cancelled instead.')], 400);
        }

        $blockers = [
            'items' => ['بنود شغل', 'labour lines'],
            'partUsages' => ['قطع غيار', 'parts'],
            'stockMovements' => ['حركة مخزن', 'stock movements'],
            'invoices' => ['فاتورة', 'an invoice'],
            'quotations' => ['مقايسة', 'a quotation'],
            'inspections' => ['فحص', 'an inspection'],
            'tasks' => ['مهام فنيين', 'technician tasks'],
            'qualityReviews' => ['مراجعة جودة', 'a quality review'],
            'expenses' => ['مصروفات', 'expenses'],
            'warranties' => ['ضمان', 'warranties'],
            'warrantyClaims' => ['شكوى ضمان', 'warranty claims'],
            'followups' => ['أوامر شغل تابعة ليه', 'follow-up orders'],
        ];
        $found = [];
        foreach ($blockers as $relation => [$ar, $en]) {
            if ($workOrder->{$relation}()->exists()) {
                $found[] = UiLang::lang($request) === 'en' ? $en : $ar;
            }
        }
        if ($found) {
            return response()->json(['detail' => $this->tr($request,
                'مينفعش يتحذف لأن عليه: '.implode('، ', $found).'. غيّر حالته لـ«ملغي» بدل الحذف.',
                'It cannot be deleted because it has: '.implode(', ', $found).'. Set it to Cancelled instead.')], 400);
        }

        $label = $workOrder->number;
        $before = [
            'label' => $label,
            'customer' => $workOrder->customer?->name,
            'complaint' => $workOrder->complaint,
            'status' => $workOrder->status,
        ];
        $paths = $workOrder->photos()->pluck('path')->all();
        DB::transaction(function () use ($workOrder) {
            // لو جاي من حجز: الحجز يرجع «مؤكد» عشان يقدر يتحوّل تاني لو احتاج
            if ($workOrder->booking_id) {
                Booking::whereKey($workOrder->booking_id)
                    ->where('status', 'converted')->update(['status' => 'confirmed']);
            }
            $workOrder->delete(); // صفوف الصور بتتمسح معاه (cascade)
        });
        foreach ($paths as $path) {
            ImageUpload::delete($path);
        }
        $this->audit->log($request, 'delete', $workOrder, $label, $before,
            objectType: 'workorder', objectId: $workOrder->id);

        return response()->json(null, 204);
    }

    public function update(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if ($workOrder->status === WorkOrder::STATUS_DELIVERED
            && array_filter(array_keys($request->all()), fn ($k) => ! in_array($k, ['status', 'notes'], true))) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }

        $validator = Validator::make($this->normalizedData($request), [
            'customer_id' => ['sometimes', 'integer', 'exists:customers,id'],
            'vehicle_id' => ['sometimes', 'nullable', 'integer', 'exists:vehicles,id'],
            'booking_id' => ['sometimes', 'nullable', 'integer', 'exists:bookings,id'],
            'status' => ['sometimes', 'string'],
            'technician' => ['sometimes', 'nullable', 'string', 'max:80'],
            'technician_ref_id' => ['sometimes', 'nullable', 'integer', 'exists:technicians,id'],
            'mileage_in' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'complaint' => ['sometimes', 'nullable', 'string'],
            'diagnosis' => ['sometimes', 'nullable', 'string'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'discount' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'tax_rate' => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:100'],
        ]);
        $errors = $validator->errors()->toArray();
        if ($errors) {
            return response()->json($errors, 400);
        }

        $data = $this->normalizedData($request);
        if (array_key_exists('status', $data) && $data['status'] !== $workOrder->status) {
            $statusError = $this->validateStatusTransition($request, $workOrder, (string) $data['status']);
            if ($statusError !== null) {
                return response()->json(['status' => [$statusError]], 400);
            }
        }

        $v = $validator->validated();
        $before = $workOrder->status;
        if (array_key_exists('technician_ref_id', $v)) {
            $v['technician'] = $v['technician_ref_id'] ? Technician::find($v['technician_ref_id'])->name : '';
        }
        foreach (['technician', 'complaint', 'diagnosis', 'notes'] as $text) {
            if (array_key_exists($text, $v) && $v[$text] === null) {
                $v[$text] = '';
            }
        }
        foreach (['discount', 'tax_rate'] as $num) {
            if (array_key_exists($num, $v) && $v[$num] === null) {
                $v[$num] = 0;
            }
        }
        // تعديل البيانات (غير الحالة اللي ليها سطر لوحدها): بنسجّل اللي اتغير بس
        $tracked = array_values(array_intersect(
            ['complaint', 'diagnosis', 'notes', 'technician', 'mileage_in', 'discount', 'tax_rate', 'customer_id', 'vehicle_id'],
            array_keys($v)));
        $old = $workOrder->only($tracked);
        $workOrder->fill($v);
        $workOrder->save();

        $changed = array_keys(array_intersect_key($workOrder->getChanges(), array_flip($tracked)));
        if ($changed) {
            $this->audit->log($request, 'work_order_edit', $workOrder, $workOrder->number,
                array_intersect_key($old, array_flip($changed)), $workOrder->only($changed));
        }
        if ($workOrder->status !== $before) {
            $this->audit->log($request, 'work_order_status', $workOrder, $workOrder->number,
                ['status' => $before], ['status' => $workOrder->status]);
        }

        return response()->json(Serializers::workOrder($workOrder->load(['customer', 'vehicle'])));
    }

    private function validateStatusTransition(Request $request, WorkOrder $order, string $value): ?string
    {
        $current = $order->status;
        if ($value === $current) {
            return null;
        }
        if (! in_array($value, WorkOrder::STATUSES, true)) {
            return $this->tr($request, 'حالة غير صحيحة', 'Invalid status');
        }
        if ($current === WorkOrder::STATUS_CANCELLED) {
            return $this->tr($request,
                'أمر الشغل ده ملغي والقطع رجعت للمخزن، فمينفعش يتفتح تاني. اعمل أمر شغل جديد.',
                'This work order is cancelled and the parts went back to stock, so it cannot be reopened. Create a new work order.');
        }
        if ($current === WorkOrder::STATUS_DELIVERED) {
            return $this->tr($request,
                'أمر الشغل ده اتسلّم للعميل، فمينفعش تغيّر حالته. اعمل أمر شغل جديد.',
                'This work order was delivered to the customer, so its status cannot change. Create a new work order.');
        }
        if ($value === WorkOrder::STATUS_DELIVERED) {
            $statuses = $order->invoices()->pluck('status')->all();
            if ($statuses && array_unique($statuses) === ['void']) {
                return $this->tr($request,
                    'فاتورة أمر الشغل ده ملغية. اعمل فاتورة جديدة الأول وبعدين سلّم العربية.',
                    'The invoice for this work order is void. Create a new invoice first, then deliver the car.');
            }
        }
        if (AddonsCatalog::enabled('technicians') && in_array($value, [WorkOrder::STATUS_DONE, WorkOrder::STATUS_DELIVERED], true)) {
            $n = $order->tasks()->whereIn('status', WorkTask::OPEN)->count();
            if ($n) {
                return $this->tr($request,
                    "فيه {$n} مهمة لسه مخلصتش على أمر الشغل ده. اقفلها أو الغيها الأول.",
                    "{$n} task(s) on this work order are not finished. Close or cancel them first.");
            }
        }
        if ($value === WorkOrder::STATUS_DELIVERED && AddonsCatalog::enabled('technicians')) {
            $last = $order->qualityReviews()->first();
            if ($last === null || $last->result !== 'pass') {
                return $this->tr($request,
                    'لازم مراجعة جودة «مقبول» قبل تسليم العربية. سجّل المراجعة الأول.',
                    'A “pass” quality review is required before delivering the car. Record the review first.');
            }
        }
        $allowed = WorkOrder::TRANSITIONS[$current] ?? [];
        if (! in_array($value, $allowed, true)) {
            $labels = WorkOrder::STATUS_LABELS;
            $next = implode('، ', array_map(fn ($s) => $labels[$s], $allowed));

            return $this->tr($request,
                "مينفعش تنقل أمر الشغل من «{$labels[$current]}» إلى «{$labels[$value]}». الخطوة الجاية المسموحة: {$next}.",
                "The work order cannot move from «{$labels[$current]}» to «{$labels[$value]}». The allowed next step: {$next}.");
        }

        return null;
    }

    // ===== بنود الأجرة =====

    public function itemsIndex(WorkOrder $workOrder): JsonResponse
    {
        return response()->json($workOrder->items()->get()
            ->map(fn ($i) => Serializers::workOrderItem($i))->values());
    }

    public function itemsStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if ($workOrder->status === WorkOrder::STATUS_DELIVERED) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        if ($blocked = $this->needsApproval($request, $workOrder)) {
            return $blocked;
        }

        $validator = Validator::make($this->normalizedData($request), [
            'service_id' => ['nullable', 'integer', 'exists:services,id'],
            'description' => ['required', 'string', 'max:200'],
            'quantity' => ['nullable', 'numeric', 'gt:0'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'warranty_days' => ['nullable', 'integer', 'min:0'],
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();

        $item = WorkOrderItem::create([
            'work_order_id' => $workOrder->id,
            'service_id' => $v['service_id'] ?? null,
            'description' => $v['description'],
            'quantity' => $v['quantity'] ?? 1,
            'unit_price' => $v['unit_price'] ?? 0,
            'warranty_days' => $v['warranty_days'] ?? 0,
        ]);
        $this->audit->log($request, 'work_order_item', $workOrder, "{$workOrder->number}: {$item->description}",
            null, ['quantity' => Money::fmt($item->quantity), 'unit_price' => Money::fmt($item->unit_price)]);

        return response()->json(Serializers::workOrderItem($item), 201);
    }

    public function itemDestroy(Request $request, WorkOrder $workOrder, int $item): JsonResponse
    {
        if ($workOrder->status === WorkOrder::STATUS_DELIVERED) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        $row = WorkOrderItem::where('id', $item)->where('work_order_id', $workOrder->id)->firstOrFail();
        $label = "{$workOrder->number}: {$row->description}";
        $before = ['label' => $label, 'quantity' => Money::fmt($row->quantity), 'unit_price' => Money::fmt($row->unit_price)];
        $row->delete();
        $this->audit->log($request, 'delete', $row, $label, $before,
            objectType: 'workorderitem', objectId: $row->id);

        return response()->json(null, 204);
    }

    // ===== قطع الغيار =====

    public function partsIndex(WorkOrder $workOrder): JsonResponse
    {
        return response()->json($workOrder->partUsages()->with('part')->get()
            ->map(fn ($u) => Serializers::partUsage($u))->values());
    }

    public function partsStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if ($workOrder->status === WorkOrder::STATUS_DELIVERED) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        if ($blocked = $this->needsApproval($request, $workOrder)) {
            return $blocked;
        }

        $validator = Validator::make($this->normalizedData($request), [
            'part_id' => ['required', 'integer', 'exists:parts,id'],
            'quantity' => ['nullable', 'integer', 'min:1'],
            'unit_price' => ['nullable', 'numeric', 'min:0'],
            'warranty_days' => ['nullable', 'integer', 'min:0'],
            'customer_supplied' => ['nullable', 'boolean'],
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        $part = Part::findOrFail($v['part_id']);
        $customerSupplied = (bool) ($v['customer_supplied'] ?? false);
        $qty = (int) ($v['quantity'] ?? 1);

        if ($workOrder->status === WorkOrder::STATUS_CANCELLED) {
            return response()->json(['work_order' => [$this->tr($request,
                'أمر الشغل ده ملغي، فمينفعش تصرف عليه قطع غيار.',
                'This work order is cancelled, so parts cannot be issued against it.')]], 400);
        }
        if (! $customerSupplied && $part->stock_qty < $qty) {
            return response()->json(['quantity' => [$this->tr($request,
                "الرصيد المتاح {$part->stock_qty} فقط",
                "Only {$part->stock_qty} left in stock")]], 400);
        }

        $usage = PartUsage::create([
            'work_order_id' => $workOrder->id,
            'part_id' => $part->id,
            'quantity' => $qty,
            'unit_price' => $v['unit_price'] ?? null,
            'warranty_days' => $v['warranty_days'] ?? 0,
            'customer_supplied' => $customerSupplied,
        ]);

        if ($customerSupplied) {
            $this->audit->log($request, 'stock_change', $part, $part->name_ar,
                ['stock_qty' => $part->stock_qty],
                ['stock_qty' => $part->stock_qty, 'kind' => 'customer_supplied', 'quantity' => $qty,
                    'reason' => "قطعة من العميل على أمر شغل {$workOrder->number} (مفيش خصم من المخزن)"]);
        } else {
            $part->refresh();
            $this->audit->log($request, 'stock_change', $part, $part->name_ar,
                ['stock_qty' => $part->stock_qty + $qty],
                ['stock_qty' => $part->stock_qty, 'kind' => 'out', 'quantity' => $qty,
                    'reason' => "صرف على أمر شغل {$workOrder->number}"]);
        }

        return response()->json(Serializers::partUsage($usage), 201);
    }

    public function partDestroy(Request $request, WorkOrder $workOrder, int $usageId): JsonResponse
    {
        if ($workOrder->status === WorkOrder::STATUS_DELIVERED) {
            return response()->json(['detail' => $this->lockedMessage($request)], 400);
        }
        $usage = PartUsage::with('part')->where('id', $usageId)
            ->where('work_order_id', $workOrder->id)->firstOrFail();
        $part = $usage->part;

        if ($usage->customer_supplied) {
            $this->audit->log($request, 'delete', $usage, $part->name_ar,
                ['customer_supplied' => true, 'quantity' => $usage->quantity, 'work_order' => $workOrder->number],
                objectType: 'partusage', objectId: $usage->id);
            $usage->delete();

            return response()->json(null, 204);
        }

        $before = $part->stock_qty;
        $part->stock_qty += $usage->quantity;
        $part->save();
        StockMovement::create([
            'part_id' => $part->id, 'kind' => 'in', 'quantity' => $usage->quantity,
            'reason' => "إرجاع من أمر شغل {$workOrder->number}", 'work_order_id' => $workOrder->id,
        ]);
        $this->audit->log($request, 'stock_change', $part, $part->name_ar,
            ['stock_qty' => $before],
            ['stock_qty' => $part->stock_qty, 'kind' => 'in', 'quantity' => $usage->quantity,
                'reason' => "إرجاع من أمر شغل {$workOrder->number}"]);
        $usage->delete();

        return response()->json(null, 204);
    }

    // ===== فاتورة من أمر شغل =====

    public function invoiceStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        $existing = $workOrder->invoices()->where('status', '!=', Invoice::STATUS_VOID)->orderBy('id')->first();
        if ($existing) {
            return response()->json(['detail' => $this->tr($request,
                "فيه فاتورة بالفعل لأمر الشغل ده: {$existing->number}",
                "This work order already has an invoice: {$existing->number}")], 400);
        }

        $items = $workOrder->items()->get();
        $usages = $workOrder->partUsages()->with('part')->whereNull('returned_at')->get();

        if ($workOrder->status === WorkOrder::STATUS_CANCELLED && $items->isEmpty() && $usages->isEmpty()) {
            return response()->json(['detail' => $this->tr($request,
                'أمر الشغل ده ملغي ومفيهوش أي بنود (أجرة أو قطع غيار)، فمفيش حاجة تتحسب على العميل. ضيف بند أجرة الأول لو فيه رسم تشخيص مثلًا، وبعدها اعمل الفاتورة.',
                'This work order is cancelled and has no lines (labour or parts), so there is nothing to bill the customer. Add a labour line first if there is a diagnosis fee, then create the invoice.')], 400);
        }

        $invoice = DB::transaction(function () use ($workOrder, $items, $usages) {
            $invoice = Invoice::create([
                'work_order_id' => $workOrder->id,
                'customer_id' => $workOrder->customer_id,
                'vehicle_id' => $workOrder->vehicle_id,
                'tax_rate' => $workOrder->tax_rate,
                'discount' => $workOrder->discount,
                'quotation_id' => AddonsCatalog::enabled('quotations') ? $workOrder->activeQuotation()?->id : null,
            ]);
            foreach ($items as $item) {
                InvoiceLine::create([
                    'invoice_id' => $invoice->id, 'description' => $item->description,
                    'quantity' => $item->quantity, 'unit_price' => $item->unit_price,
                ]);
            }
            foreach ($usages as $usage) {
                InvoiceLine::create([
                    'invoice_id' => $invoice->id,
                    'description' => "{$usage->part->name_ar} ({$usage->part->code})",
                    'quantity' => $usage->quantity, 'unit_price' => $usage->unit_price,
                ]);
            }

            return $invoice;
        });
        $this->audit->log($request, 'invoice_create', $invoice, "{$invoice->number} · {$workOrder->number}",
            null, ['total' => Money::fmt($invoice->fresh()->total)]);

        return response()->json(Serializers::invoice($invoice->load(['customer', 'vehicle', 'workOrder'])), 201);
    }
}
