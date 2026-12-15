<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkshopSettings;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WorkshopSettingsController extends Controller
{
    private function payload(WorkshopSettings $s): array
    {
        return [
            'daily_capacity' => $s->daily_capacity,
            'max_per_slot' => $s->max_per_slot,
            'slot_minutes' => $s->slot_minutes,
            'hours' => $s->getHours(),
        ];
    }

    public function show(): JsonResponse
    {
        return response()->json($this->payload(WorkshopSettings::getSolo()));
    }

    public function update(Request $request): JsonResponse
    {
        $s = WorkshopSettings::getSolo();
        $data = $request->all();
        $errors = [];
        $numbers = [];

        $limits = [
            'daily_capacity' => [1, 60],
            'max_per_slot' => [1, 20],
            'slot_minutes' => [15, 240],
        ];
        foreach ($limits as $field => [$low, $high]) {
            if (array_key_exists($field, $data)) {
                $raw = $data[$field];
                if (! is_numeric($raw) || (string) (int) $raw !== (string) $raw && ! is_int($raw)) {
                    // int('x') في بايثون بيرمي خطأ — هنا بنتحقق إن القيمة رقم صحيح
                    if (! is_int($raw) && ! (is_string($raw) && preg_match('/^-?\d+$/', trim($raw)))) {
                        $errors[$field] = UiLang::tr($request, 'لازم رقم صحيح', 'Must be a whole number');
                        continue;
                    }
                }
                $value = (int) $raw;
                if ($value < $low || $value > $high) {
                    $errors[$field] = UiLang::tr($request,
                        "القيمة لازم تكون بين {$low} و {$high}",
                        "The value must be between {$low} and {$high}");
                } else {
                    $numbers[$field] = $value;
                }
            }
        }

        $hours = null;
        if (array_key_exists('hours', $data)) {
            $raw = $data['hours'];
            $rows = [];
            if (is_array($raw)) {
                foreach ($raw as $r) {
                    if (is_array($r) && isset($r['day']) && is_int($r['day']) && $r['day'] >= 0 && $r['day'] <= 6) {
                        $rows[$r['day']] = $r;
                    }
                }
            }
            if (count($rows) !== 7) {
                $errors['hours'] = UiLang::tr($request,
                    'مواعيد العمل لازم تغطي الأيام السبعة',
                    'Working hours must cover all seven days');
            } else {
                $hours = [];
                for ($d = 0; $d < 7; $d++) {
                    $closed = (bool) ($rows[$d]['closed'] ?? false);
                    $open = (string) ($rows[$d]['open'] ?? '');
                    $close = (string) ($rows[$d]['close'] ?? '');
                    if (! $closed) {
                        if (! preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $open) || ! preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $close)) {
                            $errors['hours'] = UiLang::tr($request, 'صيغة الوقت غلط، استخدم HH:MM', 'Wrong time format, use HH:MM');
                            break;
                        }
                        if ($open >= $close) {
                            $errors['hours'] = UiLang::tr($request,
                                'وقت الفتح لازم يكون قبل وقت الإغلاق',
                                'Opening time must be before closing time');
                            break;
                        }
                    }
                    $hours[] = ['day' => $d, 'closed' => $closed, 'open' => $open !== '' ? $open : '09:00', 'close' => $close !== '' ? $close : '18:00'];
                }
                if ($hours !== null && ! isset($errors['hours'])) {
                    if (collect($hours)->every(fn ($r) => $r['closed'])) {
                        $errors['hours'] = UiLang::tr($request, 'اختار يوم عمل واحد على الأقل', 'Pick at least one working day');
                    } else {
                        $slot = $numbers['slot_minutes'] ?? $s->slot_minutes;
                        foreach ($hours as $r) {
                            if ($r['closed']) {
                                continue;
                            }
                            [$h1, $m1] = array_map('intval', explode(':', $r['open']));
                            [$h2, $m2] = array_map('intval', explode(':', $r['close']));
                            if (($h2 * 60 + $m2) - ($h1 * 60 + $m1) < $slot) {
                                $errors['slot_minutes'] = UiLang::tr($request,
                                    'مدة الميعاد أطول من يوم العمل كله',
                                    'The slot length is longer than the whole working day');
                                break;
                            }
                        }
                    }
                }
            }
        }
        if ($hours === null && isset($numbers['slot_minutes'])) {
            foreach ($s->getHours() as $r) {
                if ($r['closed']) {
                    continue;
                }
                [$h1, $m1] = array_map('intval', explode(':', $r['open']));
                [$h2, $m2] = array_map('intval', explode(':', $r['close']));
                if (($h2 * 60 + $m2) - ($h1 * 60 + $m1) < $numbers['slot_minutes']) {
                    $errors['slot_minutes'] = UiLang::tr($request,
                        'مدة الميعاد أطول من يوم العمل كله',
                        'The slot length is longer than the whole working day');
                    break;
                }
            }
        }

        if ($errors) {
            return response()->json($errors, 400);
        }

        foreach ($numbers as $field => $value) {
            $s->{$field} = $value;
        }
        if ($hours !== null) {
            $s->hours = $hours;
        }
        $s->save();

        return response()->json($this->payload($s->refresh()));
    }
}
