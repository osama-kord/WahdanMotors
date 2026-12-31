<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\Part;
use App\Models\PartUsage;
use App\Models\WorkOrder;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * ملخص الورشة لفترة (النهارده، امبارح، الأسبوع، الشهر، الشهر اللي فات، أو من تاريخ لتاريخ):
 * أرقام الشغل والفلوس مقارنة بالفترة اللي قبلها، وخط زمني باللي حصل من سجل المراجعة.
 */
class SummaryController extends Controller
{
    public const PERIODS = ['today', 'yesterday', 'week', 'month', 'last_month', 'custom'];

    private const TIMELINE_LIMIT = 300;

    public function show(Request $request): JsonResponse
    {
        $period = in_array($request->query('period'), self::PERIODS, true) ? $request->query('period') : 'today';
        [$start, $end, $prevStart, $prevEnd] = $this->range($period, $request);
        if ($start === null) {
            return response()->json(['detail' => 'اختار تاريخ البداية والنهاية (والنهاية بعد البداية، ولحد سنة).'], 400);
        }

        $timeline = AuditLog::whereBetween('created_at', [$start, $end])
            ->orderByDesc('created_at')->orderByDesc('id');
        $timelineTotal = (clone $timeline)->count();

        return response()->json([
            'period' => $period,
            'from' => $start->toDateString(),
            'to' => $end->toDateString(),
            'previous' => ['from' => $prevStart->toDateString(), 'to' => $prevEnd->toDateString()],
            'current' => $this->metrics($start, $end),
            'before' => $this->metrics($prevStart, $prevEnd),
            'lists' => $this->lists($start, $end),
            'now' => $this->snapshot(),
            'timeline_total' => $timelineTotal,
            'timeline' => $timeline->limit(self::TIMELINE_LIMIT)->get()->map(fn (AuditLog $r) => [
                'id' => $r->id,
                'at' => $r->created_at?->toIso8601String(),
                'username' => $r->username,
                'action' => $r->action,
                'action_label' => AuditLog::ACTIONS[$r->action] ?? $r->action,
                'object_type' => $r->object_type,
                'object_id' => $r->object_id,
                'label' => $r->object_label,
                'after' => $r->after,
            ])->values(),
        ]);
    }

    /** بداية ونهاية الفترة، والفترة اللي قبلها بنفس الطول (أو الشهر اللي قبله). الأسبوع بيبدأ السبت. */
    private function range(string $period, Request $request): array
    {
        $today = Carbon::today();
        switch ($period) {
            case 'yesterday':
                $s = $today->copy()->subDay();

                return [$s, $s->copy()->endOfDay(), $s->copy()->subDay(), $s->copy()->subDay()->endOfDay()];
            case 'week':
                $s = $today->copy()->startOfWeek(Carbon::SATURDAY);
                $e = $today->copy()->endOfDay();
                $len = (int) $s->diffInDays($today);

                return [$s, $e, $s->copy()->subWeek(), $s->copy()->subWeek()->addDays($len)->endOfDay()];
            case 'month':
                $s = $today->copy()->startOfMonth();
                $prev = $s->copy()->subMonthNoOverflow();
                // نفس عدد الأيام من الشهر اللي فات، عشان المقارنة تبقى عادلة في نص الشهر
                $prevEnd = $prev->copy()->addDays((int) $s->diffInDays($today));
                if ($prevEnd->gt($prev->copy()->endOfMonth())) {
                    $prevEnd = $prev->copy()->endOfMonth();
                }

                return [$s, $today->copy()->endOfDay(), $prev, $prevEnd->endOfDay()];
            case 'last_month':
                $s = $today->copy()->startOfMonth()->subMonthNoOverflow();
                $p = $s->copy()->subMonthNoOverflow();

                return [$s, $s->copy()->endOfMonth(), $p, $p->copy()->endOfMonth()];
            case 'custom':
                $from = $this->date($request->query('from'));
                $to = $this->date($request->query('to'));
                if (! $from || ! $to || $to->lt($from) || (int) $from->diffInDays($to) > 366) {
                    return [null, null, null, null];
                }
                $days = (int) $from->diffInDays($to) + 1;

                return [$from, $to->copy()->endOfDay(), $from->copy()->subDays($days), $from->copy()->subDay()->endOfDay()];
            default:
                return [$today, $today->copy()->endOfDay(), $today->copy()->subDay(), $today->copy()->subDay()->endOfDay()];
        }
    }

    private function date(mixed $v): ?Carbon
    {
        if (! is_string($v) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) {
            return null;
        }
        try {
            return Carbon::createFromFormat('Y-m-d', $v)->startOfDay();
        } catch (\Throwable) {
            return null;
        }
    }

    /** أرقام الفترة: الشغل والفلوس. */
    private function metrics(Carbon $start, Carbon $end): array
    {
        $bookings = Booking::whereBetween('created_at', [$start, $end]);
        $closed = WorkOrder::whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->whereBetween('closed_at', [$start, $end])->with(['items', 'partUsages'])->get();

        $workValue = 0.0;
        foreach ($closed as $wo) {
            $workValue += (float) $wo->subtotal;
        }

        $sales = Invoice::salesBetween($start->toDateString(), $end->toDateString())->sum(fn ($i) => (float) $i->net_sale);

        return [
            'bookings' => (clone $bookings)->count(),
            'bookings_cancelled' => (clone $bookings)->where('status', 'cancelled')->count(),
            'cars_in' => WorkOrder::whereBetween('opened_at', [$start, $end])->count(),
            'cars_done' => $closed->count(),
            'new_customers' => Customer::whereBetween('created_at', [$start, $end])->where('phone', '!=', '')->count(),
            // قيمة الشغل اللي خلص في الفترة (قبل الضريبة)، والفلوس اللي دخلت فعلًا
            'work_value' => Money::fmt($workValue),
            'direct_sales' => Money::fmt($sales),
            'collected' => Money::fmt((float) InvoicePayment::whereBetween('paid_at', [$start, $end])->sum('amount')),
            'invoices' => Invoice::whereBetween('created_at', [$start, $end])->where('status', '!=', Invoice::STATUS_VOID)->count(),
        ];
    }

    /** أكتر الخدمات المطلوبة، القطع اللي اتصرفت، ومصادر الحجوزات. */
    private function lists(Carbon $start, Carbon $end): array
    {
        $services = Booking::whereBetween('bookings.created_at', [$start, $end])
            ->where('bookings.status', '!=', 'cancelled')
            ->join('services', 'services.id', '=', 'bookings.service_id')
            ->selectRaw('services.name_ar as name, COUNT(bookings.id) as count')
            ->groupBy('services.name_ar')->orderByDesc('count')->limit(5)->get()
            ->map(fn ($r) => ['name' => $r->name, 'count' => (int) $r->count])->values();

        // على أوامر الشغل، ومعاها اللي اتباع مباشر
        $used = PartUsage::whereBetween('part_usages.created_at', [$start, $end])
            ->whereNull('returned_at')
            ->join('parts', 'parts.id', '=', 'part_usages.part_id')
            ->selectRaw('parts.name_ar as name, SUM(part_usages.quantity) as quantity')
            ->groupBy('parts.name_ar')->pluck('quantity', 'name')->map(fn ($q) => (int) $q)->all();
        foreach (Invoice::salesBetween($start->toDateString(), $end->toDateString()) as $sale) {
            foreach ($sale->lines->whereNotNull('part_id') as $line) {
                $used[$line->part->name_ar] = ($used[$line->part->name_ar] ?? 0) + (int) $line->quantity;
            }
        }
        $parts = collect($used)->sortDesc()->take(5)
            ->map(fn ($q, $name) => ['name' => $name, 'quantity' => $q])->values();

        $sources = Booking::whereBetween('created_at', [$start, $end])
            ->selectRaw("COALESCE(NULLIF(source, ''), 'direct') as source, COUNT(id) as count")
            ->groupBy('source')->orderByDesc('count')->limit(6)->get()
            ->map(fn ($r) => ['source' => $r->source, 'count' => (int) $r->count])->values();

        return ['services' => $services, 'parts' => $parts, 'sources' => $sources];
    }

    /** الوضع دلوقتي (مش مربوط بالفترة). */
    private function snapshot(): array
    {
        $unpaid = Invoice::where('status', Invoice::STATUS_SENT)->get();
        $owed = 0.0;
        foreach ($unpaid as $inv) {
            $owed += (float) $inv->balance;
        }

        return [
            'in_workshop' => WorkOrder::whereNotIn('status', [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED])->count(),
            'pending_bookings' => Booking::where('status', 'pending')->count(),
            'unpaid_invoices' => $unpaid->filter(fn ($i) => (float) $i->balance > 0)->count(),
            'owed' => Money::fmt($owed),
            'low_stock' => Part::where('is_active', true)->whereColumn('stock_qty', '<=', 'reorder_level')->count(),
        ];
    }
}
