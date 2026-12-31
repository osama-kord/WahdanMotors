<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Invoice;
use App\Models\InvoicePayment;
use App\Models\Part;
use App\Models\WorkOrder;
use App\Support\Money;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class StatsController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $today = Carbon::today();
        $open = WorkOrder::whereNotIn('status', [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED]);

        $low = Part::where('is_active', true)
            ->whereColumn('stock_qty', '<=', 'reorder_level')
            ->orderBy('stock_qty')->orderBy('name_ar')->get();

        $unpaid = Invoice::whereNotIn('status', [Invoice::STATUS_PAID, Invoice::STATUS_VOID, Invoice::STATUS_DRAFT])->get();
        $unpaidTotal = 0.0;
        foreach ($unpaid as $inv) {
            $unpaidTotal += (float) $inv->balance;
        }

        $data = [
            'open_work_orders' => (clone $open)->count(),
            'in_progress' => (clone $open)->where('status', WorkOrder::STATUS_IN_PROGRESS)->count(),
            'waiting_parts' => (clone $open)->where('status', WorkOrder::STATUS_WAITING_PARTS)->count(),
            'today_bookings' => Booking::whereDate('preferred_date', $today)->where('status', '!=', 'cancelled')->count(),
            'pending_bookings' => Booking::where('status', 'pending')->count(),
            'low_stock_parts' => $low->count(),
            'low_stock_names' => $low->take(5)->pluck('name_ar')->values(),
            'unpaid_invoices' => $unpaid->count(),
            'unpaid_total' => Money::fmt($unpaidTotal),
            'low_stock' => $low->map(fn ($p) => [
                'id' => $p->id, 'name' => $p->name_ar,
                'stock_qty' => $p->stock_qty, 'reorder_level' => $p->reorder_level,
            ])->values(),
        ];

        return response()->json(array_merge($data, $this->analytics($request)));
    }

    private function analytics(Request $request): array
    {
        $daysRaw = $request->query('days', 30);
        $days = is_numeric($daysRaw) ? (int) $daysRaw : 30;
        $days = max(1, min($days, 365));
        $start = Carbon::today()->subDays($days - 1);
        $startDt = $start->copy()->startOfDay();

        $closed = WorkOrder::whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->where('closed_at', '>=', $startDt)
            ->with(['customer', 'items.service', 'partUsages.part'])
            ->get();

        $revenue = 0.0;
        $partsCost = 0.0;
        $laborRev = 0.0;
        $partsRev = 0.0;
        $byDay = [];
        $services = [];
        $parts = [];
        $techs = [];

        foreach ($closed as $wo) {
            $rev = (float) $wo->subtotal;
            $revenue += $rev;
            $laborRev += (float) $wo->labor_total;
            $partsRev += (float) $wo->parts_total;
            $day = $wo->closed_at ? Carbon::parse($wo->closed_at)->toDateString() : $start->toDateString();
            $byDay[$day] = ($byDay[$day] ?? 0) + $rev;

            foreach ($wo->items as $it) {
                $name = $it->service?->name_ar ?: $it->description;
                $services[$name] ??= ['orders' => [], 'revenue' => 0.0];
                $services[$name]['orders'][$wo->id] = true;
                $services[$name]['revenue'] += (float) $it->total;
            }
            foreach ($wo->partUsages as $u) {
                if ($u->returned_at !== null) {
                    continue;
                }
                $pname = $u->part?->name_ar ?? '';
                $parts[$pname] ??= ['quantity' => 0, 'revenue' => 0.0];
                if ($u->customer_supplied) {
                    $parts[$pname]['revenue'] += (float) $u->total;
                    continue;
                }
                $partsCost += (float) $u->cost_total;
                $parts[$pname]['quantity'] += (int) $u->quantity;
                $parts[$pname]['revenue'] += (float) $u->total;
            }

            $tech = trim((string) ($wo->technician ?? '')) ?: UiLang::tr($request, 'من غير فني', 'No technician');
            $techs[$tech] ??= ['orders' => 0, 'revenue' => 0.0, 'seconds' => 0.0];
            $techs[$tech]['orders']++;
            $techs[$tech]['revenue'] += $rev;
            if ($wo->closed_at && $wo->opened_at) {
                $techs[$tech]['seconds'] += Carbon::parse($wo->closed_at)->timestamp - Carbon::parse($wo->opened_at)->timestamp;
            }
        }

        // متوسط أمر الشغل بيتحسب من أوامر الشغل بس
        $ordersRevenue = $revenue;
        foreach (Invoice::salesBetween($start->toDateString(), Carbon::today()->toDateString()) as $sale) {
            $rev = (float) $sale->net_sale;
            $revenue += $rev;
            $day = $sale->issued_at->toDateString();
            $byDay[$day] = ($byDay[$day] ?? 0) + $rev;
            foreach ($sale->lines as $line) {
                if (! $line->part_id) {
                    $laborRev += (float) $line->total;
                    continue;
                }
                $partsRev += (float) $line->total;
                $partsCost += (float) $line->cost_total;
                $pname = $line->part?->name_ar ?? '';
                $parts[$pname] ??= ['quantity' => 0, 'revenue' => 0.0];
                $parts[$pname]['quantity'] += (int) $line->quantity;
                $parts[$pname]['revenue'] += (float) $line->total;
            }
        }

        $payments = (float) InvoicePayment::where('paid_at', '>=', $startDt)->sum('amount');
        $closedCount = $closed->count();

        // عملاء رجعوا أكتر من مرة (كل الفترة)
        $repeatRows = WorkOrder::whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->selectRaw('customer_id, COUNT(*) as orders')
            ->groupBy('customer_id')->having('orders', '>=', 2)
            ->orderByDesc('orders')->limit(10)->get();

        $repeat = [];
        foreach ($repeatRows as $row) {
            $cust = $closed->firstWhere('customer_id', $row->customer_id)?->customer
                ?? \App\Models\Customer::find($row->customer_id);
            $spent = 0.0;
            foreach (WorkOrder::where('customer_id', $row->customer_id)
                ->whereIn('status', WorkOrder::CLOSED_STATUSES)->get() as $w) {
                $spent += (float) $w->subtotal;
            }
            $repeat[] = [
                'id' => $row->customer_id,
                'name' => $cust?->name,
                'phone' => $cust?->phone,
                'orders' => (int) $row->orders,
                'spent' => Money::fmt($spent),
            ];
        }
        usort($repeat, fn ($a, $b) => $b['orders'] <=> $a['orders'] ?: strcmp((string) $a['name'], (string) $b['name']));

        $repeatCount = WorkOrder::whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->select('customer_id')->groupBy('customer_id')
            ->havingRaw('COUNT(*) >= 2')->get()->count();
        $customersTotal = WorkOrder::whereIn('status', WorkOrder::CLOSED_STATUSES)
            ->distinct()->count('customer_id');

        ksort($byDay);
        $servicesList = [];
        foreach ($services as $name => $v) {
            $servicesList[] = ['name' => $name, 'orders' => count($v['orders']), 'revenue' => $v['revenue']];
        }
        usort($servicesList, fn ($a, $b) => $b['orders'] <=> $a['orders'] ?: $b['revenue'] <=> $a['revenue']);

        $partsList = [];
        foreach ($parts as $name => $v) {
            $partsList[] = ['name' => $name, 'quantity' => $v['quantity'], 'revenue' => $v['revenue']];
        }
        usort($partsList, fn ($a, $b) => $b['quantity'] <=> $a['quantity'] ?: $b['revenue'] <=> $a['revenue']);

        $techsList = [];
        foreach ($techs as $name => $v) {
            $techsList[] = [
                'name' => $name, 'orders' => $v['orders'],
                'revenue' => $v['revenue'],
                'avg_days' => $v['orders'] ? round($v['seconds'] / $v['orders'] / 86400, 1) : 0.0,
            ];
        }
        usort($techsList, fn ($a, $b) => $b['orders'] <=> $a['orders'] ?: strcmp($a['name'], $b['name']));

        return [
            'period_days' => $days,
            'period_start' => $start->toDateString(),
            'closed_orders' => $closedCount,
            'revenue' => Money::fmt($revenue),
            'labor_revenue' => Money::fmt($laborRev),
            'parts_revenue' => Money::fmt($partsRev),
            'parts_cost' => Money::fmt($partsCost),
            'profit' => Money::fmt($revenue - $partsCost),
            'average_order' => $closedCount ? Money::fmt($ordersRevenue / $closedCount) : '0.00',
            'collected' => Money::fmt($payments),
            'revenue_by_day' => collect($byDay)->map(fn ($v, $d) => ['date' => $d, 'revenue' => Money::fmt($v)])->values(),
            'top_services' => collect(array_slice($servicesList, 0, 5))->map(fn ($s) => [
                'name' => $s['name'], 'orders' => $s['orders'], 'revenue' => Money::fmt($s['revenue']),
            ])->values(),
            'top_parts' => collect(array_slice($partsList, 0, 5))->map(fn ($p) => [
                'name' => $p['name'], 'quantity' => $p['quantity'], 'revenue' => Money::fmt($p['revenue']),
            ])->values(),
            'technicians' => collect($techsList)->map(fn ($t) => [
                'name' => $t['name'], 'orders' => $t['orders'],
                'revenue' => Money::fmt($t['revenue']), 'avg_days' => $t['avg_days'],
            ])->values(),
            'repeat_customers' => $repeat,
            'repeat_customer_count' => $repeatCount,
            'customers_with_closed_orders' => $customersTotal,
        ];
    }
}
