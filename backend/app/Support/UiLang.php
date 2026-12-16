<?php

namespace App\Support;

use Illuminate\Http\Request;

/**
 * رسائل الواجهة بلغتين — نفس common/i18n.py في نسخة Django:
 * 'en' لو الواجهة طالبة إنجليزي، وغير كده 'ar'.
 */
class UiLang
{
    public static function lang(?Request $request): string
    {
        if ($request === null) {
            return 'ar';
        }
        $header = trim((string) ($request->header('Accept-Language') ?? ''));
        if ($header === '') {
            return 'ar';
        }
        $first = strtolower(trim(explode(';', explode(',', $header)[0])[0]));

        return str_starts_with($first, 'en') ? 'en' : 'ar';
    }

    public static function fromData(?Request $request, mixed $data): string
    {
        $raw = '';
        if (is_array($data) && isset($data['lang'])) {
            $raw = (string) $data['lang'];
        } elseif ($request !== null) {
            $raw = (string) ($request->header('Accept-Language') ?? '');
        }
        $first = strtolower(trim(explode(';', explode(',', $raw)[0])[0]));

        return str_starts_with($first, 'en') ? 'en' : 'ar';
    }

    public static function tr(?Request $request, string $ar, string $en): string
    {
        return self::lang($request) === 'en' ? $en : $ar;
    }
}
