<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\WorkshopSettings;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * المواعيد المتاحة والتحقق من ميعاد الحجز — نفس workshop/availability.py.
 */
class Availability
{
    public const ACTIVE_STATUSES = ['pending', 'confirmed'];

    /**
     * قائمة المواعيد المتاحة في يوم معين مع عدد المحجوز في كل ميعاد.
     *
     * @return array<int, array{time: string, booked: int, capacity: int, available: bool}>
     */
    public function slotsFor(CarbonInterface $day, ?WorkshopSettings $settings = null): array
    {
        $s = $settings ?: WorkshopSettings::getSolo();
        $step = $s->slot_minutes > 0 ? (int) $s->slot_minutes : 60;
        $today = Carbon::today();
        $span = $s->hoursFor((int) $day->dayOfWeekIso - 1);
        if ($day->startOfDay()->lt($today) || $span === null) {
            return [];
        }

        [$openAt, $closeAt] = [$span['open'], $span['close']];
        $dateString = $day->format('Y-m-d');
        $dayBooked = Booking::whereIn('status', self::ACTIVE_STATUSES)
            ->whereDate('preferred_date', $dateString)->count();
        $nowTime = now()->format('H:i');

        $out = [];
        $cursor = Carbon::parse("{$dateString} {$openAt}:00");
        $end = Carbon::parse("{$dateString} {$closeAt}:00");
        while ($cursor->lt($end)) {
            $slotTime = $cursor->format('H:i');
            $booked = Booking::whereIn('status', self::ACTIVE_STATUSES)
                ->whereDate('preferred_date', $dateString)
                ->where('preferred_time', $slotTime)->count();
            $available = $booked < (int) $s->max_per_slot && $dayBooked < (int) $s->daily_capacity;
            if ($day->isToday() && $slotTime <= $nowTime) {
                $available = false;
            }
            $out[] = [
                'time' => $slotTime,
                'booked' => $booked,
                'capacity' => (int) $s->max_per_slot,
                'available' => $available,
            ];
            $cursor->addMinutes($step);
        }

        return $out;
    }

    /**
     * أقرب ميعاد فاضي من النهارده لحد $days يوم قدام (للصفحة الرئيسية).
     *
     * @return array{date: string, time: string}|null
     */
    public function nextSlot(int $days = 14): ?array
    {
        $s = WorkshopSettings::getSolo();
        $day = Carbon::today();
        for ($i = 0; $i < $days; $i++, $day = $day->copy()->addDay()) {
            foreach ($this->slotsFor($day->copy(), $s) as $slot) {
                if ($slot['available']) {
                    return ['date' => $day->format('Y-m-d'), 'time' => $slot['time']];
                }
            }
        }

        return null;
    }

    /**
     * (ok, reason) — هل ينفع نحجز في الميعاد ده؟ السبب بلغة الواجهة.
     *
     * @return array{0: bool, 1: string}
     */
    public function checkSlot(CarbonInterface $day, string $slotTime, string $lang = 'ar'): array
    {
        $t = fn (string $ar, string $en): string => $lang === 'en' ? $en : $ar;
        $s = WorkshopSettings::getSolo();
        $today = Carbon::today();
        if ($day->startOfDay()->lt($today)) {
            return [false, $t('لا يمكن الحجز في تاريخ سابق', 'You cannot book a date in the past')];
        }
        $span = $s->hoursFor((int) $day->dayOfWeekIso - 1);
        if ($span === null) {
            return [false, $t('المركز مقفول في اليوم ده، اختار يوم تاني', 'The center is closed that day. Pick another day.')];
        }
        [$openAt, $closeAt] = [$span['open'], $span['close']];
        if (! ($openAt <= $slotTime && $slotTime < $closeAt)) {
            return [false, $t(
                "مواعيد العمل من {$openAt} إلى {$closeAt}",
                "Working hours are {$openAt} to {$closeAt}"
            )];
        }
        if ($day->isToday() && $slotTime <= now()->format('H:i')) {
            return [false, $t('الميعاد ده عدّى، اختار وقت لاحق', 'That time has already passed. Pick a later time.')];
        }
        $dateString = $day->format('Y-m-d');
        $bookedAtSlot = Booking::whereIn('status', self::ACTIVE_STATUSES)
            ->whereDate('preferred_date', $dateString)
            ->where('preferred_time', $slotTime)->count();
        if ($bookedAtSlot >= (int) $s->max_per_slot) {
            return [false, $t('الميعاد ده مكتمل، اختار وقت تاني', 'That slot is full. Pick another time.')];
        }
        $bookedDay = Booking::whereIn('status', self::ACTIVE_STATUSES)
            ->whereDate('preferred_date', $dateString)->count();
        if ($bookedDay >= (int) $s->daily_capacity) {
            return [false, $t('المركز مليان في اليوم ده، اختار يوم تاني', 'The center is fully booked that day. Pick another day.')];
        }

        return [true, ''];
    }
}
