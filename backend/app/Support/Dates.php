<?php

namespace App\Support;

use Carbon\Carbon;

/** نفس add_months: نفس اليوم بعد عدد شهور، مع تثبيت اليوم على آخر الشهر. */
class Dates
{
    public static function addMonths(\DateTimeInterface $day, int $months): Carbon
    {
        $day = $day instanceof Carbon ? $day : Carbon::instance(\DateTime::createFromInterface($day));
        $index = ($day->month - 1) + $months;
        $year = $day->year + intdiv($index, 12);
        $month = ($index % 12) + 1;
        $lastDay = Carbon::create($year, $month, 1)->daysInMonth;

        return $day->copy()->setDate($year, $month, min($day->day, $lastDay));
    }
}
