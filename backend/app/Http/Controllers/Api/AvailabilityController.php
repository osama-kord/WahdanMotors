<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkshopSettings;
use App\Services\Availability;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * المواعيد المتاحة في يوم معين — متاح للجميع (نموذج الحجز).
 */
class AvailabilityController extends Controller
{
    public function __construct(private Availability $availability)
    {
    }

    /** أقرب ميعاد فاضي، أو null لو مفيش خلال أسبوعين */
    public function next(): JsonResponse
    {
        return response()->json(['next' => $this->availability->nextSlot()]);
    }

    public function show(Request $request): JsonResponse
    {
        $raw = $request->query('date');
        try {
            $day = Carbon::parse((string) $raw);
            // Carbon::parse بيقبل صيغ كتير؛ نسخة Django بتقبل YYYY-MM-DD بس
            if (! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $raw)) {
                throw new \InvalidArgumentException('bad date');
            }
        } catch (\Throwable) {
            return response()->json([
                'detail' => UiLang::tr($request, 'تاريخ غير صحيح', 'Invalid date'),
            ], 400);
        }

        $settings = WorkshopSettings::getSolo();
        $span = $settings->hoursFor((int) $day->dayOfWeekIso - 1);
        $row = $settings->getHours()[(int) $day->dayOfWeekIso - 1];

        return response()->json([
            'date' => $day->format('Y-m-d'),
            'open_time' => $row['open'],
            'close_time' => $row['close'],
            'is_working_day' => $span !== null,
            'slots' => $this->availability->slotsFor($day, $settings),
        ]);
    }
}
