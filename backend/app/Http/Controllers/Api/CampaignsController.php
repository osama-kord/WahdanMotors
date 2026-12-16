<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Invoice;
use App\Models\WorkOrder;
use App\Support\AddonsCatalog;
use App\Support\Money;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CampaignsController extends Controller
{
    private const ALIASES = [
        'fb' => 'facebook', 'face' => 'facebook', 'facebook.com' => 'facebook',
        'm.facebook.com' => 'facebook', 'l.facebook.com' => 'facebook', 'meta' => 'facebook',
        'ig' => 'instagram', 'insta' => 'instagram', 'instagram.com' => 'instagram', 'l.instagram.com' => 'instagram',
        'wa' => 'whatsapp', 'whats' => 'whatsapp', 'wa.me' => 'whatsapp',
        'google.com' => 'google', 'adwords' => 'google', 'google ads' => 'google', 'googleads' => 'google',
        'tt' => 'tiktok', 'tik tok' => 'tiktok', 'tiktok.com' => 'tiktok',
    ];

    private const NO_SOURCE = ['', 'direct', '(direct)', 'none', '(none)', 'null', 'undefined', 'unknown'];

    private static function cleanText(mixed $value, int $limit): string
    {
        $text = preg_replace('/\s+/', ' ', mb_strtolower(trim((string) ($value ?? '')))) ?? '';

        return mb_substr($text, 0, $limit);
    }

    private static function sourceKey(mixed $raw): string
    {
        $s = self::cleanText($raw, 60);
        if (in_array($s, self::NO_SOURCE, true)) {
            return '';
        }

        return self::ALIASES[$s] ?? $s;
    }

    private static function campaignKey(mixed $raw): string
    {
        $s = self::cleanText($raw, 80);

        return trim(preg_replace('/[\s_\-+.]+/', ' ', $s) ?? '');
    }

    private static function zero(): array
    {
        return ['bookings' => 0, 'cancelled' => 0, 'work_orders' => 0,
            'invoiced' => 0.0, 'collected' => 0.0, 'waiting' => 0, 'waiting_value' => 0.0];
    }

    private static function add(array &$bucket, array $entry): void
    {
        foreach (['bookings', 'cancelled', 'work_orders', 'waiting', 'invoiced', 'collected', 'waiting_value'] as $k) {
            $bucket[$k] += $entry[$k];
        }
    }

    private static function money(array $bucket): array
    {
        $out = $bucket;
        foreach (['invoiced', 'collected', 'waiting_value'] as $k) {
            $out[$k] = Money::fmt($bucket[$k]);
        }

        return $out;
    }

    private static function entry(Booking $booking): array
    {
        $wo = $booking->workOrder;
        $cancelled = $booking->status === 'cancelled';
        $e = self::zero();
        $e['bookings'] = 1;
        $e['cancelled'] = $cancelled ? 1 : 0;
        if ($wo !== null) {
            $e['work_orders'] = 1;
        }
        $issued = $wo ? $wo->invoices()->whereIn('status', [Invoice::STATUS_SENT, Invoice::STATUS_PAID])->get() : collect();
        if ($issued->isNotEmpty()) {
            foreach ($issued as $inv) {
                $e['invoiced'] += (float) $inv->total;
                $e['collected'] += (float) $inv->amount_paid;
            }
        } elseif (! $cancelled) {
            $e['waiting'] = 1;
            if ($wo !== null && $wo->status !== WorkOrder::STATUS_CANCELLED) {
                $e['waiting_value'] = (float) $wo->total;
            }
        }

        return $e;
    }

    public function index(Request $request): JsonResponse
    {
        if (! AddonsCatalog::enabled('campaigns')) {
            $spec = AddonsCatalog::spec('campaigns');
            return response()->json([
                'detail' => UiLang::tr($request,
                    "إضافة «{$spec['ar']}» مقفولة. شغّلها من الإعدادات الأول.",
                    "The \"{$spec['en']}\" add-on is off. Turn it on from Settings first."),
                'code' => 'feature_off',
                'addon' => 'campaigns',
            ], 403);
        }

        $start = null;
        $end = null;
        try {
            if ($request->query('from')) {
                $start = Carbon::createFromFormat('Y-m-d', (string) $request->query('from'))->startOfDay();
            }
            if ($request->query('to')) {
                $end = Carbon::createFromFormat('Y-m-d', (string) $request->query('to'))->endOfDay();
            }
        } catch (\Throwable) {
            return response()->json(['detail' => UiLang::tr($request,
                'التاريخ لازم يكون بصيغة سنة-شهر-يوم', 'Dates must look like YYYY-MM-DD')], 400);
        }
        if ($start && $end && $start->gt($end)) {
            return response()->json(['detail' => UiLang::tr($request,
                'بداية الفترة لازم تكون قبل نهايتها', 'The start of the range must be before its end')], 400);
        }

        $query = Booking::with('workOrder.invoices');
        if ($start) {
            $query->where('created_at', '>=', $start);
        }
        if ($end) {
            $query->where('created_at', '<=', $end);
        }

        $groups = [];
        $labels = [];
        $noneBucket = self::zero();
        $total = self::zero();

        foreach ($query->get() as $booking) {
            $entry = self::entry($booking);
            self::add($total, $entry);
            $sk = self::sourceKey($booking->source);
            $ck = self::campaignKey($booking->utm_campaign);
            if ($sk === '' && $ck === '') {
                self::add($noneBucket, $entry);
                continue;
            }
            $key = $sk.'|'.$ck;
            $groups[$key] ??= self::zero();
            self::add($groups[$key], $entry);
            $shown = self::cleanText($booking->utm_campaign, 80);
            $labels[$key][$shown] = ($labels[$key][$shown] ?? 0) + 1;
        }

        $rows = [];
        foreach ($groups as $key => $bucket) {
            [$sk, $ck] = explode('|', $key, 2);
            $shown = '';
            if ($ck !== '') {
                $counts = $labels[$key];
                arsort($counts);
                $shown = (string) array_key_first($counts);
            }
            $rows[] = ['source' => $sk, 'campaign' => $shown] + $bucket;
        }
        usort($rows, fn ($a, $b) => $b['invoiced'] <=> $a['invoiced']
            ?: $b['work_orders'] <=> $a['work_orders']
            ?: $b['bookings'] <=> $a['bookings']
            ?: strcmp($a['source'], $b['source']) ?: strcmp($a['campaign'], $b['campaign']));

        $best = null;
        if ($rows) {
            $top = $rows[0];
            $best = [
                'source' => $top['source'], 'campaign' => $top['campaign'],
                'bookings' => $top['bookings'], 'work_orders' => $top['work_orders'],
                'invoiced' => Money::fmt($top['invoiced']),
                'basis' => $top['invoiced'] > 0 ? 'money' : ($top['work_orders'] > 0 ? 'orders' : 'bookings'),
            ];
        }

        $walkQuery = WorkOrder::whereNull('booking_id')->with('invoices');
        if ($start) {
            $walkQuery->where('opened_at', '>=', $start);
        }
        if ($end) {
            $walkQuery->where('opened_at', '<=', $end);
        }
        $walkInvoiced = 0.0;
        $walkCount = 0;
        foreach ($walkQuery->get() as $wo) {
            $walkCount++;
            foreach ($wo->invoices as $inv) {
                if (in_array($inv->status, [Invoice::STATUS_SENT, Invoice::STATUS_PAID], true)) {
                    $walkInvoiced += (float) $inv->total;
                }
            }
        }

        return response()->json([
            'from' => $start?->toDateString(),
            'to' => $end?->toDateString(),
            'rows' => collect($rows)->map(fn ($r) => self::money($r))->values(),
            'no_campaign' => self::money($noneBucket),
            'total' => self::money($total),
            'best' => $best,
            'walk_in' => ['work_orders' => $walkCount, 'invoiced' => Money::fmt($walkInvoiced)],
        ]);
    }
}
