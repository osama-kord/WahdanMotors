<?php

namespace App\Http\Controllers\Api;

use App\Support\ImageUpload;
use App\Models\WorkOrderPhoto;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Part;
use App\Models\PartUsage;
use App\Models\Quotation;
use App\Models\QuotationLine;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;
use App\Services\AuditLogger;
use App\Support\Money;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * المقايسات وموافقات العملاء: إنشاء، بنود (أجرة / قطع)، إرسال، قرار العميل لكل بند،
 * نسخة جديدة، وتنفيذ البنود المعتمدة على أمر الشغل.
 */
class QuotationController extends Controller
{
    private const OPEN_WO = ['draft', 'open', 'in_progress', 'waiting_parts'];

    public function __construct(private AuditLogger $audit)
    {
    }

    // ---------------------------------------------------------------- serializers

    public static function line(QuotationLine $l): array
    {
        return [
            'id' => $l->id,
            'quotation' => $l->quotation_id,
            'kind' => $l->kind,
            'kind_label' => QuotationLine::KINDS[$l->kind] ?? $l->kind,
            'part' => $l->part_id,
            'part_name' => $l->part?->name_ar ?? '',
            'part_stock' => $l->part?->stock_qty,
            'description' => $l->description,
            'details' => $l->details,
            'quantity' => Money::fmt($l->quantity),
            'unit_price' => Money::fmt($l->unit_price),
            'total' => $l->total,
            'decision' => $l->decision,
            'decision_label' => QuotationLine::DECISIONS[$l->decision] ?? $l->decision,
            'decided_at' => $l->decided_at?->toIso8601String(),
            'decided_via' => $l->decided_via,
            'decided_via_label' => QuotationLine::CHANNELS[$l->decided_via] ?? '',
            'decided_by' => $l->decided_by,
            'decision_note' => $l->decision_note,
            'consumed' => $l->consumed,
        ];
    }

    public static function quotation(Quotation $q): array
    {
        $q->loadMissing(['customer', 'vehicle', 'workOrder', 'lines.part', 'lines.workOrderItem', 'lines.partUsage', 'invoices']);

        return [
            'id' => $q->id,
            'number' => $q->number,
            'version' => $q->version,
            'label' => $q->label,
            'public_token' => $q->public_token,
            'customer' => $q->customer_id,
            'customer_name' => $q->customer?->name,
            'customer_phone' => $q->customer?->phone,
            'vehicle' => $q->vehicle_id,
            'vehicle_label' => $q->vehicle?->label ?? '', 'vehicle_plate' => $q->vehicle?->plate_number ?? '',
            'work_order' => $q->work_order_id,
            'work_order_number' => $q->workOrder?->number ?? '',
            'status' => $q->status,
            'status_label' => Quotation::STATUSES[$q->status] ?? $q->status,
            'notes' => $q->notes,
            'sent_at' => $q->sent_at?->toIso8601String(),
            'decided_at' => $q->decided_at?->toIso8601String(),
            'created_by' => $q->created_by,
            'created_at' => $q->created_at?->toIso8601String(),
            'lines' => $q->lines->map(fn ($l) => self::line($l))->values(),
            'labor_total' => $q->labor_total,
            'parts_total' => $q->parts_total,
            'total' => $q->total,
            'approved_total' => $q->approved_total,
            'pending_count' => $q->pending_count,
            'invoices' => $q->invoices->map(fn ($i) => ['id' => $i->id, 'number' => $i->number, 'status' => $i->status])->values(),
            'is_latest' => $q->status !== 'superseded',
            'unapplied_approved' => $q->lines->filter(fn ($l) => $l->decision === 'approved' && ! $l->consumed)->count(),
        ];
    }

    private function fresh(int $id): array
    {
        return self::quotation(Quotation::findOrFail($id));
    }

    private function locked(Request $request): string
    {
        return UiLang::tr($request,
            'المقايسة دي اتبعتت للعميل فمينفعش تتعدل. اعمل نسخة جديدة منها وعدّل فيها والعميل يوافق على النسخة الجديدة.',
            'This quotation was sent to the customer, so it cannot be edited. Create a new version of it, edit that one, and the customer approves the new version.');
    }

    private function detail(string $msg, int $status = 400): JsonResponse
    {
        return response()->json(['detail' => $msg], $status);
    }

    // ---------------------------------------------------------------- quotation CRUD

    public function index(Request $request): JsonResponse
    {
        $qs = Quotation::with(['customer', 'vehicle', 'workOrder', 'lines.part', 'lines.workOrderItem', 'lines.partUsage', 'invoices'])
            ->orderByDesc('created_at')->orderByDesc('id');
        $status = $request->query('status');
        if (array_key_exists((string) $status, Quotation::STATUSES)) {
            $qs->where('status', $status);
        } elseif ($request->query('all') !== '1') {
            $qs->where('status', '!=', 'superseded');
        }
        if ($c = $request->query('customer')) {
            $qs->where('customer_id', $c);
        }
        if ($w = $request->query('work_order')) {
            $qs->where('work_order_id', $w);
        }
        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $qs->where(function ($q) use ($search) {
                $q->where('number', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"))
                    ->orWhereHas('vehicle', fn ($v) => $v->where('plate_number', 'like', "%{$search}%"));
            });
        }

        return response()->json($qs->get()->map(fn ($q) => self::quotation($q))->values());
    }

    /** نفس validate() في السيريالايزر: العميل والعربية وأمر الشغل لازم يتفقوا. */
    private function validateHeader(Request $request, array $data, ?Quotation $inst): array
    {
        $errors = [];
        $wo = $inst?->workOrder;
        if (array_key_exists('work_order', $data)) {
            $wo = $data['work_order'] ? WorkOrder::find($data['work_order']) : null;
            if ($data['work_order'] && ! $wo) {
                return [['work_order' => [UiLang::tr($request, 'أمر الشغل مش موجود', 'The work order was not found')]], null];
            }
        }
        $customer = $inst?->customer;
        if (array_key_exists('customer', $data)) {
            $customer = $data['customer'] ? Customer::find($data['customer']) : null;
            if ($data['customer'] && ! $customer) {
                return [['customer' => [UiLang::tr($request, 'العميل مش موجود', 'The customer was not found')]], null];
            }
        }
        $vehicle = $inst?->vehicle;
        if (array_key_exists('vehicle', $data)) {
            $vehicle = $data['vehicle'] ? Vehicle::find($data['vehicle']) : null;
            if ($data['vehicle'] && ! $vehicle) {
                return [['vehicle' => [UiLang::tr($request, 'العربية مش موجودة', 'The vehicle was not found')]], null];
            }
        }
        if ($wo !== null) {
            if ($customer === null) {
                $customer = $wo->customer;
            }
            if ($vehicle === null && $wo->vehicle_id && ! array_key_exists('vehicle', $data)) {
                $vehicle = $wo->vehicle;
            }
            if ($wo->customer_id !== $customer->id) {
                $errors['work_order'] = [UiLang::tr($request, 'أمر الشغل ده بتاع عميل تاني', 'That work order belongs to a different customer')];
            } elseif (in_array($wo->status, ['delivered', 'cancelled'], true)) {
                $errors['work_order'] = [UiLang::tr($request,
                    'أمر الشغل ده اتسلّم أو اتلغى، فمينفعش تتعمل له مقايسة',
                    'That work order was delivered or cancelled, so a quotation cannot be made for it')];
            } else {
                $other = $wo->quotations()->where('status', '!=', 'superseded');
                if ($inst !== null) {
                    $other->where('number', '!=', $inst->number);
                }
                if ($other->exists()) {
                    $errors['work_order'] = [UiLang::tr($request,
                        'أمر الشغل ده عليه مقايسة بالفعل. عدّلها أو اعمل لها نسخة جديدة.',
                        'That work order already has a quotation. Edit it or create a new version.')];
                }
            }
        }
        if (! $errors && $customer === null) {
            $errors['customer'] = [UiLang::tr($request, 'العميل مطلوب', 'The customer is required')];
        }
        if (! $errors && $vehicle !== null && $vehicle->customer_id !== $customer->id) {
            $errors['vehicle'] = [UiLang::tr($request, 'العربية دي مش بتاعة العميل ده', 'That vehicle does not belong to this customer')];
        }

        return [$errors, ['work_order_id' => $wo?->id, 'customer_id' => $customer?->id, 'vehicle_id' => $vehicle?->id]];
    }

    public function store(Request $request): JsonResponse
    {
        [$errors, $ids] = $this->validateHeader($request, $request->all(), null);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $q = Quotation::create($ids + [
            'notes' => (string) ($request->input('notes') ?? ''),
            'created_by' => $request->user()?->username ?? '',
        ]);
        $this->audit->log($request, 'quotation_create', $q, $q->label, null,
            ['customer' => $q->customer->name, 'work_order' => $q->workOrder?->number]);

        return response()->json($this->fresh($q->id), 201);
    }

    public function show(Quotation $quotation): JsonResponse
    {
        return response()->json(self::quotation($quotation));
    }

    public function update(Request $request, Quotation $quotation): JsonResponse
    {
        if ($quotation->status === 'superseded') {
            return $this->detail(UiLang::tr($request, 'دي نسخة قديمة من المقايسة، مينفعش تتعدل.',
                'This is an old version of the quotation, so it cannot be edited.'));
        }
        $data = $request->all();
        if ($quotation->status !== 'draft' && array_diff(array_keys($data), ['work_order'])) {
            return $this->detail($this->locked($request));
        }
        [$errors, $ids] = $this->validateHeader($request, $data, $quotation);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $quotation->fill($ids);
        if (array_key_exists('notes', $data)) {
            $quotation->notes = (string) ($data['notes'] ?? '');
        }
        $quotation->save();

        return response()->json($this->fresh($quotation->id));
    }

    public function destroy(Request $request, Quotation $quotation): JsonResponse
    {
        if ($request->user()?->role !== 'admin') {
            return $this->detail('هذه العملية للمدير فقط', 403);
        }
        if ($quotation->status !== 'draft') {
            return $this->detail(UiLang::tr($request,
                'مينفعش تحذف مقايسة اتبعتت للعميل. اعمل نسخة جديدة بدل الحذف.',
                'A quotation sent to the customer cannot be deleted. Create a new version instead.'));
        }
        $before = ['status' => $quotation->status, 'total' => $quotation->total];
        $label = $quotation->label;
        $id = $quotation->id;
        $quotation->delete();
        $this->audit->log($request, 'delete', null, $label, $before, objectType: 'quotation', objectId: $id);

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- lines

    public function linesIndex(Quotation $quotation): JsonResponse
    {
        return response()->json($quotation->lines()->with(['part', 'workOrderItem', 'partUsage'])->get()
            ->map(fn ($l) => self::line($l))->values());
    }

    /** نفس QuotationLineSerializer.validate. بيرجّع [errors, attrs]. */
    private function validateLine(Request $request, array $data, ?QuotationLine $inst): array
    {
        $errors = [];
        foreach (['quantity', 'unit_price'] as $f) {
            if (array_key_exists($f, $data) && $data[$f] !== null && $data[$f] !== '' && ! is_numeric($data[$f])) {
                $errors[$f] = [$f === 'quantity'
                    ? UiLang::tr($request, 'الكمية لازم تكون رقم', 'The quantity must be a number')
                    : UiLang::tr($request, 'السعر لازم يكون رقم', 'The price must be a number')];
            }
        }
        if (array_key_exists('quantity', $data) && is_numeric($data['quantity']) && (float) $data['quantity'] < 0.01) {
            $errors['quantity'] = [UiLang::tr($request, 'الكمية لازم تكون أكبر من صفر', 'The quantity must be greater than zero')];
        }
        if (array_key_exists('unit_price', $data) && is_numeric($data['unit_price']) && (float) $data['unit_price'] < 0) {
            $errors['unit_price'] = [UiLang::tr($request, 'السعر مينفعش يكون بالسالب', 'The price cannot be negative')];
        }
        if (array_key_exists('kind', $data) && ! array_key_exists((string) $data['kind'], QuotationLine::KINDS)) {
            $errors['kind'] = [UiLang::tr($request, 'النوع مش صحيح', 'Invalid kind')];
        }
        if ($errors) {
            return [$errors, null];
        }

        $attrs = [];
        foreach (['kind', 'description', 'details', 'quantity', 'unit_price'] as $f) {
            if (array_key_exists($f, $data) && $data[$f] !== null && $data[$f] !== '') {
                $attrs[$f] = is_string($data[$f]) ? trim($data[$f]) : $data[$f];
            } elseif (array_key_exists($f, $data) && in_array($f, ['description', 'details'], true)) {
                $attrs[$f] = '';
            }
        }
        $kind = $attrs['kind'] ?? ($inst?->kind ?? 'labor');
        $part = $inst?->part;
        if (array_key_exists('part', $data)) {
            $part = $data['part'] ? Part::find($data['part']) : null;
        }
        $qty = $attrs['quantity'] ?? ($inst?->quantity ?? 1);

        if ($kind === 'part') {
            if ($part === null) {
                return [['part' => [UiLang::tr($request, 'اختار قطعة الغيار من المخزن', 'Pick the part from stock')]], null];
            }
            if (! $part->is_active) {
                return [['part' => [UiLang::tr($request, 'القطعة دي مش متاحة', 'This part is not active')]], null];
            }
            if ((float) $qty != floor((float) $qty)) {
                return [['quantity' => [UiLang::tr($request, 'كمية القطع لازم تكون رقم صحيح', 'A part quantity must be a whole number')]], null];
            }
            if (! array_key_exists('unit_price', $attrs) && ($inst === null || $inst->part_id !== $part->id)) {
                $attrs['unit_price'] = $part->sale_price;
            }
            if (empty($attrs['description']) && ! ($inst && $inst->description)) {
                $attrs['description'] = $part->name_ar;
            }
            $attrs['part_id'] = $part->id;
        } else {
            $attrs['part_id'] = null;
            if (empty($attrs['description']) && ! ($inst && $inst->description)) {
                return [['description' => [UiLang::tr($request, 'وصف الأجرة مطلوب', 'A description of the labour is required')]], null];
            }
        }
        if (isset($attrs['description'])) {
            $attrs['description'] = mb_substr($attrs['description'], 0, 200);
        }
        if (isset($attrs['details'])) {
            $attrs['details'] = mb_substr($attrs['details'], 0, 300);
        }

        return [null, $attrs];
    }

    public function linesStore(Request $request, Quotation $quotation): JsonResponse
    {
        if ($quotation->status !== 'draft') {
            return $this->detail($this->locked($request));
        }
        [$errors, $attrs] = $this->validateLine($request, $request->all(), null);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $line = QuotationLine::create($attrs + ['quotation_id' => $quotation->id]);

        return response()->json(self::line($line->load('part')), 201);
    }

    private function lineGuard(Request $request, QuotationLine $line): ?JsonResponse
    {
        if ($line->quotation->status !== 'draft') {
            return $this->detail($this->locked($request));
        }
        if ($line->consumed) {
            return $this->detail(UiLang::tr($request,
                'البند ده اتنفّذ على أمر الشغل بالفعل (موافقة العميل عليه متسجلة)، فمينفعش يتعدل أو يتحذف.',
                'This line was already applied to the work order (the customer approval is on record), so it cannot be edited or deleted.'));
        }

        return null;
    }

    private function findLine(Quotation $quotation, int $lineId): QuotationLine
    {
        return QuotationLine::with(['quotation', 'part'])->where('quotation_id', $quotation->id)->findOrFail($lineId);
    }

    public function lineShow(Quotation $quotation, int $line): JsonResponse
    {
        return response()->json(self::line($this->findLine($quotation, $line)));
    }

    public function lineUpdate(Request $request, Quotation $quotation, int $line): JsonResponse
    {
        $row = $this->findLine($quotation, $line);
        if ($blocked = $this->lineGuard($request, $row)) {
            return $blocked;
        }
        [$errors, $attrs] = $this->validateLine($request, $request->all(), $row);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $row->fill($attrs)->save();

        return response()->json(self::line($row->fresh('part')));
    }

    public function lineDestroy(Request $request, Quotation $quotation, int $line): JsonResponse
    {
        $row = $this->findLine($quotation, $line);
        if ($blocked = $this->lineGuard($request, $row)) {
            return $blocked;
        }
        $label = "{$quotation->label}: {$row->description}";
        $before = ['quantity' => Money::fmt($row->quantity), 'unit_price' => Money::fmt($row->unit_price), 'kind' => $row->kind];
        $id = $row->id;
        $row->delete();
        $this->audit->log($request, 'delete', null, $label, $before, objectType: 'quotationline', objectId: $id);

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- workflow

    /** تعليم المقايسة «مرسلة للعميل». مفيش إرسال تلقائي، الورشة بتبعت اللينك بنفسها. */
    public function send(Request $request, Quotation $quotation): JsonResponse
    {
        if ($quotation->status !== 'draft') {
            return $this->detail(UiLang::tr($request, 'المقايسة دي اتبعتت قبل كده.', 'This quotation was already sent.'));
        }
        if (! $quotation->lines()->exists()) {
            return $this->detail(UiLang::tr($request,
                'المقايسة فاضية. ضيف بند واحد على الأقل قبل الإرسال.',
                'The quotation is empty. Add at least one line before sending.'));
        }
        $quotation->status = 'sent';
        $quotation->sent_at = now();
        $quotation->save();
        $this->audit->log($request, 'quotation_send', $quotation, $quotation->label,
            ['status' => 'draft'], ['status' => 'sent', 'total' => $quotation->total]);

        return response()->json($this->fresh($quotation->id));
    }

    /** تسجيل قرار العميل على بند، مع السجل. بيرجّع رسالة خطأ أو null. */
    private function applyDecision(Request $request, QuotationLine $line, string $decision, string $channel, string $note, string $by): ?string
    {
        $q = $line->quotation;
        if ($q->status === 'draft') {
            return UiLang::tr($request, 'المقايسة لسه مسودة ومتبعتتش للعميل.',
                'The quotation is still a draft and was not sent to the customer.');
        }
        if ($q->status === 'superseded') {
            return UiLang::tr($request, 'دي نسخة قديمة من المقايسة. القرار بيتسجل على النسخة الأحدث.',
                'This is an old version of the quotation. The decision is recorded on the latest version.');
        }
        if ($line->consumed) {
            return UiLang::tr($request, 'البند ده اتنفّذ على أمر الشغل بالفعل، فقراره مينفعش يتغيّر.',
                'This line was already applied to the work order, so its decision cannot change.');
        }
        $before = ['decision' => $line->decision, 'decided_at' => $line->decided_at?->toIso8601String()];
        $line->decision = $decision;
        if ($decision === 'pending') {
            $line->fill(['decided_at' => null, 'decided_via' => '', 'decided_by' => '', 'decision_note' => '']);
        } else {
            $line->fill(['decided_at' => now(), 'decided_via' => $channel, 'decided_by' => $by,
                'decision_note' => mb_substr($note, 0, 300)]);
        }
        $line->save();
        $q->decided_at = now();
        $q->save();
        $q->refreshStatus();
        $this->audit->log($request, 'quotation_decision', $line, "{$q->label}: {$line->description}", $before,
            ['decision' => $decision, 'via' => $channel, 'note' => $line->decision_note,
                'decided_at' => $line->decided_at?->toIso8601String()],
            objectType: 'quotationline');

        return null;
    }

    /** موظف بيسجّل قرار العميل على بند (تليفون / شخصيًا / واتساب). */
    public function decision(Request $request, Quotation $quotation, int $line): JsonResponse
    {
        $row = $this->findLine($quotation, $line);
        $decision = $request->input('decision');
        if (! array_key_exists((string) $decision, QuotationLine::DECISIONS)) {
            return $this->detail(UiLang::tr($request,
                'القرار لازم يكون موافق أو مرفوض (أو في الانتظار للتراجع).',
                'The decision must be approve or reject (or pending, to undo).'));
        }
        $channel = (string) ($request->input('channel') ?? '');
        if ($decision !== 'pending' && ! in_array($channel, ['in_person', 'phone', 'whatsapp'], true)) {
            return $this->detail(UiLang::tr($request,
                'لازم تحدد العميل وافق إزاي: شخصيًا أو تليفون أو واتساب.',
                'Say how the customer decided: in person, by phone or on WhatsApp.'));
        }
        $err = DB::transaction(fn () => $this->applyDecision($request, $row, $decision, $channel,
            (string) ($request->input('note') ?? ''), $request->user()?->username ?? ''));
        if ($err) {
            return $this->detail($err);
        }

        return response()->json($this->fresh($quotation->id));
    }

    /**
     * نسخة جديدة: القديمة بتبقى «نسخة قديمة» والجديدة مسودة. البنود المنفّذة بتتنقل مقفولة،
     * والباقي بيرجع في الانتظار لحد ما العميل يوافق على النسخة الجديدة.
     */
    public function revise(Request $request, Quotation $quotation): JsonResponse
    {
        if ($quotation->status === 'superseded') {
            return $this->detail(UiLang::tr($request,
                'دي نسخة قديمة. اعمل النسخة الجديدة من آخر نسخة.',
                'This is an old version. Create the new version from the latest one.'));
        }
        if ($quotation->status === 'draft') {
            return $this->detail(UiLang::tr($request, 'المقايسة لسه مسودة، عدّلها مباشرة.',
                'The quotation is still a draft, edit it directly.'));
        }
        $new = DB::transaction(function () use ($request, $quotation) {
            $old = $quotation;
            $new = Quotation::create([
                'number' => $old->number, 'version' => $old->version + 1, 'customer_id' => $old->customer_id,
                'vehicle_id' => $old->vehicle_id, 'work_order_id' => $old->work_order_id, 'notes' => $old->notes,
                'status' => 'draft', 'created_by' => $request->user()?->username ?? '',
            ]);
            foreach ($old->lines()->with(['workOrderItem', 'partUsage'])->get() as $line) {
                $base = ['quotation_id' => $new->id, 'kind' => $line->kind, 'part_id' => $line->part_id,
                    'description' => $line->description, 'details' => $line->details,
                    'quantity' => $line->quantity, 'unit_price' => $line->unit_price];
                if ($line->consumed) {
                    $copy = QuotationLine::create($base + [
                        'decision' => $line->decision, 'decided_at' => $line->decided_at,
                        'decided_via' => $line->decided_via, 'decided_by' => $line->decided_by,
                        'decision_note' => $line->decision_note,
                    ]);
                    if ($line->workOrderItem) {
                        WorkOrderItem::where('id', $line->workOrderItem->id)->update(['quotation_line_id' => $copy->id]);
                    }
                    if ($line->partUsage) {
                        PartUsage::where('id', $line->partUsage->id)->update(['quotation_line_id' => $copy->id]);
                    }
                } else {
                    QuotationLine::create($base);
                }
            }
            $old->status = 'superseded';
            $old->save();
            $this->audit->log($request, 'quotation_revise', $new, $new->label,
                ['version' => $old->version, 'status' => $old->status],
                ['version' => $new->version, 'from' => $old->label]);

            return $new;
        });

        return response()->json($this->fresh($new->id), 201);
    }

    /**
     * نفّذ البنود المعتمدة بس على أمر الشغل: الأجرة بنود، والقطع بتتصرف من المخزن.
     * لو مفيش أمر شغل مربوط، بيتعمل واحد جديد من المقايسة.
     */
    public function apply(Request $request, Quotation $quotation): JsonResponse
    {
        if (in_array($quotation->status, ['draft', 'superseded'], true)) {
            return $this->detail(UiLang::tr($request,
                'المقايسة لازم تتبعت للعميل وتتعتمد الأول، وتكون آخر نسخة.',
                'The quotation must be sent to the customer and approved first, and it must be the latest version.'));
        }
        $lines = $quotation->lines()->with(['part', 'workOrderItem', 'partUsage'])->get()
            ->filter(fn ($l) => $l->decision === 'approved' && ! $l->consumed)->values();
        if ($lines->isEmpty()) {
            return $this->detail(UiLang::tr($request, 'مفيش بنود معتمدة لسه ماتنفّذتش.',
                'There are no approved lines left to apply.'));
        }
        $wo = $quotation->workOrder;
        if ($wo !== null && ! in_array($wo->status, self::OPEN_WO, true)) {
            return $this->detail(UiLang::tr($request,
                'أمر الشغل ده خلص أو اتسلّم أو اتلغى، فمينفعش يتضاف عليه شغل. اعمل أمر شغل جديد.',
                'This work order is finished, delivered or cancelled, so no work can be added to it. Create a new work order.'));
        }
        // التحقق من المخزن قبل أي كتابة
        foreach ($lines as $line) {
            if ($line->kind === 'part') {
                $qty = (int) $line->quantity;
                $part = Part::find($line->part_id);
                if ($part->stock_qty < $qty) {
                    return $this->detail(UiLang::tr($request,
                        "الرصيد المتاح من «{$part->name_ar}» {$part->stock_qty} فقط والمقايسة محتاجة {$qty}. وفّر القطعة الأول.",
                        "Only {$part->stock_qty} of «{$part->name_ar}» in stock and the quotation needs {$qty}. Supply the part first."));
                }
            }
        }

        $createdWo = false;
        DB::transaction(function () use ($request, $quotation, $lines, &$wo, &$createdWo) {
            if ($wo === null) {
                $wo = WorkOrder::create([
                    'customer_id' => $quotation->customer_id, 'vehicle_id' => $quotation->vehicle_id,
                    'status' => 'open', 'complaint' => "من المقايسة {$quotation->label}",
                ]);
                $quotation->work_order_id = $wo->id;
                $quotation->save();
                $createdWo = true;
            }
            $stockLogs = [];
            foreach ($lines as $line) {
                if ($line->kind === 'labor') {
                    WorkOrderItem::create([
                        'work_order_id' => $wo->id, 'description' => $line->description,
                        'quantity' => $line->quantity, 'unit_price' => $line->unit_price,
                        'quotation_line_id' => $line->id,
                    ]);
                } else {
                    $part = Part::lockForUpdate()->find($line->part_id);
                    $qty = (int) $line->quantity;
                    $before = $part->stock_qty;
                    $usage = PartUsage::create([
                        'work_order_id' => $wo->id, 'part_id' => $part->id, 'quantity' => $qty,
                        'unit_price' => $line->unit_price, 'quotation_line_id' => $line->id,
                    ]);
                    if (Money::cmp($usage->unit_price, $line->unit_price) !== 0) {
                        $usage->unit_price = $line->unit_price;
                        $usage->save();
                    }
                    $stockLogs[] = [$part->fresh(), $before, $qty];
                }
            }
            foreach ($stockLogs as [$part, $before, $qty]) {
                $this->audit->log($request, 'stock_change', $part, $part->name_ar, ['stock_qty' => $before],
                    ['stock_qty' => $part->stock_qty, 'kind' => 'out', 'quantity' => $qty,
                        'reason' => "صرف على أمر شغل {$wo->number} من مقايسة {$quotation->label}"]);
            }
            $this->audit->log($request, 'quotation_apply', $quotation, $quotation->label, null,
                ['work_order' => $wo->number, 'lines' => $lines->count(), 'work_order_created' => $createdWo]);
        });

        $data = $this->fresh($quotation->id);
        $data['work_order_created'] = $createdWo;

        return response()->json($data);
    }

    // ---------------------------------------------------------------- public (customer)

    private function publicQuote(string $token): ?Quotation
    {
        $q = Quotation::with(['customer', 'vehicle', 'workOrder', 'lines.workOrderItem', 'lines.partUsage'])
            ->where('public_token', $token)->firstOrFail();

        return $q->status === 'draft' ? null : $q;
    }

    private function publicPayload(Quotation $q): array
    {
        $latest = null;
        if ($q->status === 'superseded') {
            $latest = Quotation::where('number', $q->number)->whereNotIn('status', ['draft', 'superseded'])
                ->orderByDesc('version')->first();
        }

        return [
            'number' => $q->number, 'version' => $q->version, 'status' => $q->status,
            'status_label' => Quotation::STATUSES[$q->status] ?? $q->status,
            'superseded' => $q->status === 'superseded',
            'latest_token' => $latest?->public_token,
            'sent_at' => $q->sent_at?->toIso8601String(),
            'customer_name' => $q->customer?->name,
            'vehicle_label' => $q->vehicle?->label ?? '', 'vehicle_plate' => $q->vehicle?->plate_number ?? '',
            'work_order_number' => $q->workOrder?->number ?? '',
            'notes' => $q->notes,
            'lines' => $q->lines->map(fn ($l) => [
                'id' => $l->id, 'kind' => $l->kind, 'kind_label' => QuotationLine::KINDS[$l->kind] ?? $l->kind,
                'description' => $l->description, 'details' => $l->details,
                'quantity' => Money::fmt($l->quantity), 'unit_price' => Money::fmt($l->unit_price), 'total' => $l->total,
                'decision' => $l->decision, 'decision_label' => QuotationLine::DECISIONS[$l->decision] ?? $l->decision,
                'decided_at' => $l->decided_at?->toIso8601String(),
            ])->values(),
            'labor_total' => $q->labor_total, 'parts_total' => $q->parts_total,
            'total' => $q->total, 'approved_total' => $q->approved_total,
            'can_decide' => $q->status !== 'superseded' && $q->pending_count > 0,
            // صور المشكلة من أمر الشغل (عند الاستلام وأثناء الشغل) عشان العميل يشوف قبل ما يوافق
            'photos' => $q->work_order_id
                ? WorkOrderPhoto::where('work_order_id', $q->work_order_id)->whereIn('stage', ['before', 'during'])
                    ->orderBy('id')->get()->map(fn ($p) => [
                        'url' => ImageUpload::url($p->path), 'thumb_url' => ImageUpload::thumbUrl($p->path),
                        'caption' => $p->caption,
                    ])->values()
                : [],
        ];
    }

    public function publicShow(string $token): JsonResponse
    {
        $q = $this->publicQuote($token);
        if ($q === null) {
            return $this->detail('المقايسة دي لسه مسودة ومتبعتتش للعميل', 404);
        }

        return response()->json($this->publicPayload($q));
    }

    /** قرارات العميل من اللينك: [{line, decision}]. البند اللي اتقرر قبل كده مابيتغيّرش من هنا. */
    public function publicDecide(Request $request, string $token): JsonResponse
    {
        $q = $this->publicQuote($token);
        if ($q === null) {
            return $this->detail('المقايسة دي لسه مسودة ومتبعتتش للعميل', 404);
        }
        if ($q->status === 'superseded') {
            return $this->detail('دي نسخة قديمة من المقايسة. اطلب من المركز اللينك الجديد.');
        }
        $decisions = $request->input('decisions');
        if (! is_array($decisions) || ! $decisions) {
            return $this->detail('اختار قرارك على بند واحد على الأقل.');
        }
        $byId = $q->lines->keyBy('id');
        $todo = [];
        foreach ($decisions as $d) {
            $line = is_array($d) ? $byId->get((int) ($d['line'] ?? 0)) : null;
            if ($line === null || ! in_array($d['decision'] ?? null, ['approved', 'rejected'], true)) {
                return $this->detail('قرار غير صحيح.');
            }
            if ($line->decision !== 'pending') {
                return $this->detail("قرارك على «{$line->description}» اتسجل قبل كده. لو عايز تغيّره كلّم المركز.");
            }
            $todo[] = [$line, $d['decision'], (string) ($d['note'] ?? '')];
        }
        try {
            DB::transaction(function () use ($request, $q, $todo) {
                foreach ($todo as [$line, $decision, $note]) {
                    $line->setRelation('quotation', $q);
                    $err = $this->applyDecision($request, $line, $decision, 'link', $note, 'العميل');
                    if ($err) {
                        throw new \RuntimeException($err);
                    }
                }
            });
        } catch (\RuntimeException $e) {
            return $this->detail($e->getMessage());
        }

        return response()->json($this->publicPayload($this->publicQuote($token)));
    }
}
