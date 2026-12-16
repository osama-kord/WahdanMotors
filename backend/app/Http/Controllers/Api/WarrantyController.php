<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Warranty;
use App\Models\WarrantyClaim;
use App\Models\WorkOrder;
use App\Services\AuditLogger;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * الضمان وخدمة ما بعد البيع: مدة ضمان على بند أو قطعة، بداية ونهاية، ربط شكوى جديدة بأمر شغل سابق،
 * معرفة هل الإصلاح الجديد مغطى، وقرار قبول أو رفض مطالبة الضمان بسبب.
 */
class WarrantyController extends Controller
{
    public function __construct(private AuditLogger $audit)
    {
    }

    private function err(Request $request, string $ar, string $en): JsonResponse
    {
        return response()->json(['detail' => UiLang::tr($request, $ar, $en)], 400);
    }

    public static function warranty(Warranty $w): array
    {
        $w->loadMissing(['workOrder.customer', 'workOrder.vehicle']);
        $today = Carbon::today();

        return [
            'id' => $w->id, 'work_order' => $w->work_order_id, 'work_order_number' => $w->workOrder?->number,
            'customer_name' => $w->workOrder?->customer?->name, 'vehicle_label' => $w->workOrder?->vehicle?->label ?? '', 'vehicle_plate' => $w->workOrder?->vehicle?->plate_number ?? '',
            'description' => $w->description, 'days' => $w->days,
            'start_date' => $w->start_date?->format('Y-m-d'), 'end_date' => $w->end_date?->format('Y-m-d'),
            'notes' => $w->notes, 'active' => $w->activeOn(),
            'days_left' => max((int) $today->diffInDays($w->end_date->copy()->startOfDay(), false), 0),
        ];
    }

    public static function claim(WarrantyClaim $c): array
    {
        $c->loadMissing(['workOrder', 'warranty.workOrder', 'decidedBy']);

        return [
            'id' => $c->id, 'work_order' => $c->work_order_id, 'work_order_number' => $c->workOrder?->number,
            'warranty' => $c->warranty_id, 'warranty_description' => $c->warranty?->description,
            'origin_number' => $c->warranty?->workOrder?->number, 'complaint' => $c->complaint,
            'within_warranty' => (bool) $c->within_warranty, 'decision' => $c->decision,
            'decision_label' => WarrantyClaim::DECISIONS[$c->decision] ?? $c->decision, 'reason' => $c->reason,
            'decided_by_name' => $c->decidedBy?->username ?? '', 'decided_at' => $c->decided_at?->toIso8601String(),
            'created_at' => $c->created_at?->toIso8601String(),
        ];
    }

    public function index(Request $request): JsonResponse
    {
        $qs = Warranty::with(['workOrder.customer', 'workOrder.vehicle'])->orderBy('end_date')->orderBy('id');
        if ($w = $request->query('work_order')) {
            $qs->where('work_order_id', $w);
        }
        if ($v = $request->query('vehicle')) {
            $qs->whereHas('workOrder', fn ($q) => $q->where('vehicle_id', $v));
        }
        if ($c = $request->query('customer')) {
            $qs->whereHas('workOrder', fn ($q) => $q->where('customer_id', $c));
        }
        $today = Carbon::today()->toDateString();
        if ($request->query('active') === '1') {
            $qs->where('start_date', '<=', $today)->where('end_date', '>=', $today);
        }
        if ($request->query('active') === '0') {
            $qs->where(fn ($q) => $q->where('start_date', '>', $today)->orWhere('end_date', '<', $today));
        }

        return response()->json($qs->get()->map(fn ($w) => self::warranty($w))->values());
    }

    public function show(Warranty $warranty): JsonResponse
    {
        return response()->json(self::warranty($warranty));
    }

    public function update(Request $request, Warranty $warranty): JsonResponse
    {
        if ($request->user()?->role !== 'admin') {
            return response()->json(['detail' => 'هذه العملية للمدير فقط'], 403);
        }
        $before = ['end_date' => $warranty->end_date->format('Y-m-d'), 'notes' => $warranty->notes];
        if ($request->has('end_date')) {
            $raw = (string) $request->input('end_date');
            $d = preg_match('/^\d{4}-\d{2}-\d{2}$/', $raw) ? Carbon::createFromFormat('!Y-m-d', $raw) : null;
            if ($d === null) {
                return response()->json(['end_date' => [UiLang::tr($request, 'التاريخ مش صحيح', 'Invalid date')]], 400);
            }
            if ($d->lt($warranty->start_date)) {
                return response()->json(['end_date' => [UiLang::tr($request, 'نهاية الضمان قبل بدايته', 'The warranty ends before it starts')]], 400);
            }
            $warranty->end_date = $d->toDateString();
        }
        if ($request->has('notes')) {
            $warranty->notes = mb_substr((string) ($request->input('notes') ?? ''), 0, 200);
        }
        $warranty->save();
        $this->audit->log($request, 'warranty_update', $warranty, "{$warranty->workOrder->number}: {$warranty->description}",
            $before, ['end_date' => $warranty->end_date->format('Y-m-d'), 'notes' => $warranty->notes], objectType: 'warranty');

        return response()->json(self::warranty($warranty->fresh()));
    }

    /** هل أمر الشغل ده مغطى بضمان؟ بنبص على ضمانات أمر الشغل الأصلي ساعة فتح الشكوى. */
    public static function coverage(WorkOrder $wo): array
    {
        $origin = $wo->originWorkOrder;
        if ($origin === null) {
            return ['origin' => null, 'covered' => false, 'status' => 'no_origin',
                'message' => 'مفيش أمر شغل سابق مربوط بالشكوى دي.', 'warranties' => []];
        }
        $ref = ($wo->opened_at ?? now())->toDateString();
        $rows = $origin->warranties()->get()->map(fn ($w) => [
            'id' => $w->id, 'description' => $w->description, 'start_date' => $w->start_date->format('Y-m-d'),
            'end_date' => $w->end_date->format('Y-m-d'),
            'active' => $w->start_date->format('Y-m-d') <= $ref && $ref <= $w->end_date->format('Y-m-d'),
        ])->values();
        $claims = $wo->warrantyClaims()->get();
        $accepted = $claims->contains('decision', 'accepted');
        $inWarranty = $rows->contains('active', true);
        if ($rows->isEmpty()) {
            $msg = 'أمر الشغل السابق ملوش ضمان مسجّل.';
        } elseif ($accepted) {
            $msg = 'مطالبة الضمان اتقبلت: الإصلاح ده مغطى.';
        } elseif ($inWarranty) {
            $msg = 'فيه ضمان ساري وقت الشكوى. سجّل مطالبة ضمان عشان المدير يقرر.';
        } else {
            $msg = 'الضمان انتهى قبل الشكوى دي.';
        }

        return [
            'origin' => ['id' => $origin->id, 'number' => $origin->number], 'reference_date' => $ref,
            'covered' => $accepted, 'in_warranty_period' => $inWarranty,
            'status' => $accepted ? 'covered' : ($inWarranty ? 'in_period' : 'not_covered'),
            'message' => $msg, 'warranties' => $rows,
            'claims' => $claims->map(fn ($c) => self::claim($c))->values(),
        ];
    }

    public function workOrderWarranty(WorkOrder $workOrder): JsonResponse
    {
        $own = $workOrder->warranties()->get()->map(fn ($w) => self::warranty($w))->values();

        return response()->json(self::coverage($workOrder) + ['own_warranties' => $own]);
    }

    /** ربط شكوى جديدة (أمر شغل) بأمر شغل سابق لنفس العميل. */
    public function linkOrigin(Request $request, WorkOrder $workOrder): JsonResponse
    {
        $wo = $workOrder;
        if (in_array($wo->status, ['delivered', 'cancelled'], true)) {
            return $this->err($request, 'أمر الشغل ده مقفول.', 'This work order is closed.');
        }
        $raw = $request->input('origin');
        $before = ['origin' => $wo->originWorkOrder?->number];
        if ($raw === null || $raw === '' || $raw === 0 || $raw === '0') {
            if ($wo->warrantyClaims()->exists()) {
                return $this->err($request, 'عليه مطالبة ضمان، مينفعش تفصله عن الأمر الأصلي.',
                    'It has a warranty claim, so it cannot be detached from the original order.');
            }
            $wo->origin_work_order_id = null;
        } else {
            $origin = is_numeric($raw) ? WorkOrder::find((int) $raw) : null;
            if ($origin === null) {
                return $this->err($request, 'أمر الشغل الأصلي مش موجود.', 'The original work order was not found.');
            }
            if ($origin->id === $wo->id) {
                return $this->err($request, 'مينفعش تربط الأمر بنفسه.', 'A work order cannot be linked to itself.');
            }
            if ($origin->customer_id !== $wo->customer_id) {
                return $this->err($request, 'الأمر الأصلي لازم يكون لنفس العميل.', 'The original order must belong to the same customer.');
            }
            if ($origin->status !== 'delivered') {
                return $this->err($request, 'الأمر الأصلي لازم يكون اتسلّم (الضمان بيبدأ من التسليم).',
                    'The original order must be delivered (the warranty starts at delivery).');
            }
            if ($origin->opened_at > $wo->opened_at) {
                return $this->err($request, 'الأمر الأصلي لازم يكون أقدم من الشكوى الجديدة.',
                    'The original order must be older than the new claim.');
            }
            $otherClaims = $wo->warrantyClaims()->whereHas('warranty', fn ($q) => $q->where('work_order_id', '!=', $origin->id))->exists();
            if ($otherClaims) {
                return $this->err($request, 'فيه مطالبة ضمان على أمر أصلي تاني.', 'There is a warranty claim on a different original order.');
            }
            $wo->origin_work_order_id = $origin->id;
        }
        $wo->save();
        $wo->load('originWorkOrder');
        $this->audit->log($request, 'warranty_link', $wo, $wo->number, $before,
            ['origin' => $wo->originWorkOrder?->number], objectType: 'workorder');

        return response()->json(self::coverage($wo));
    }

    public function claimStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        $wo = $workOrder->load('originWorkOrder');
        if ($wo->origin_work_order_id === null) {
            return $this->err($request, 'اربط الشكوى بأمر الشغل السابق الأول.', 'Link the claim to the earlier work order first.');
        }
        if ($wo->status === 'cancelled') {
            return $this->err($request, 'أمر الشغل ده ملغي.', 'This work order is cancelled.');
        }
        $warranty = $wo->originWorkOrder->warranties()->where('warranties.id', (int) $request->input('warranty'))->first();
        if ($warranty === null) {
            return $this->err($request, 'الضمان ده مش تابع لأمر الشغل الأصلي.', 'This warranty does not belong to the original work order.');
        }
        if ($wo->warrantyClaims()->where('warranty_id', $warranty->id)->where('decision', '!=', 'rejected')->exists()) {
            return $this->err($request, 'فيه مطالبة على الضمان ده بالفعل.', 'This warranty already has a claim.');
        }
        $ref = ($wo->opened_at ?? now())->toDateString();
        $claim = WarrantyClaim::create([
            'work_order_id' => $wo->id, 'warranty_id' => $warranty->id,
            'complaint' => mb_substr((string) ($request->input('complaint') ?? ''), 0, 1000),
            'within_warranty' => $warranty->start_date->format('Y-m-d') <= $ref && $ref <= $warranty->end_date->format('Y-m-d'),
            'created_by_id' => $request->user()?->id,
        ]);
        $this->audit->log($request, 'warranty_claim', $claim, "{$wo->number} ← {$wo->originWorkOrder->number}", null,
            ['warranty' => $warranty->description, 'within_warranty' => $claim->within_warranty], objectType: 'warrantyclaim');

        return response()->json(self::claim($claim), 201);
    }

    public function claimsIndex(Request $request): JsonResponse
    {
        $qs = WarrantyClaim::with(['workOrder', 'warranty.workOrder', 'decidedBy'])->orderByDesc('created_at')->orderByDesc('id');
        if ($d = $request->query('decision')) {
            $qs->where('decision', $d);
        }

        return response()->json($qs->get()->map(fn ($c) => self::claim($c))->values());
    }

    /** قرار المدير: مقبول أو مرفوض. الرفض لازم سبب. قبول مطالبة خارج مدة الضمان لازم سبب (استثناء). */
    public function decide(Request $request, WarrantyClaim $claim): JsonResponse
    {
        if ($request->user()?->role !== 'admin') {
            return response()->json(['detail' => 'هذه العملية للمدير فقط'], 403);
        }
        $decision = $request->input('decision');
        if (! in_array($decision, ['accepted', 'rejected'], true)) {
            return $this->err($request, 'القرار لازم يكون مقبول أو مرفوض.', 'The decision must be accept or reject.');
        }
        $reason = trim((string) ($request->input('reason') ?? ''));
        if ($decision === 'rejected' && $reason === '') {
            return $this->err($request, 'اكتب سبب الرفض.', 'Write the reason for the rejection.');
        }
        if ($decision === 'accepted' && ! $claim->within_warranty && $reason === '') {
            return $this->err($request, 'الضمان كان منتهي وقت الشكوى. اكتب سبب القبول (استثناء).',
                'The warranty had expired when the claim came in. Write the reason for accepting it (exception).');
        }
        if ($claim->decision !== 'pending') {
            return $this->err($request, 'اتقرر في المطالبة دي قبل كده.', 'This claim was already decided.');
        }
        if ($claim->workOrder->status === 'cancelled') {
            return $this->err($request, 'أمر الشغل ملغي.', 'The work order is cancelled.');
        }
        $before = ['decision' => $claim->decision];
        $claim->fill(['decision' => $decision, 'reason' => $reason, 'decided_by_id' => $request->user()?->id,
            'decided_at' => now()])->save();
        $this->audit->log($request, 'warranty_decision', $claim, $claim->workOrder->number, $before,
            ['decision' => $decision, 'reason' => $reason, 'within_warranty' => $claim->within_warranty], objectType: 'warrantyclaim');

        return response()->json(self::claim($claim->fresh()));
    }
}
