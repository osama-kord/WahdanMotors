<?php

namespace App\Support;

class PhoneNumber
{
    public static function clean(?string $phone): string
    {
        return str_replace([' ', '-'], '', (string) $phone);
    }

    public static function isValid(?string $phone): bool
    {
        $cleaned = self::clean($phone);

        return $cleaned !== '' && ctype_digit($cleaned) && strlen($cleaned) >= 10;
    }

    /** mobile / landline / '' — نفس phone_kind في نسخة Django (بيطبع الرقم داخليًا أولًا). */
    public static function kind(?string $phone): string
    {
        $digits = preg_replace('/\D/', '', (string) ($phone ?? '')) ?? '';
        if ($digits === '') {
            return '';
        }
        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, '20') && in_array(strlen($digits), [11, 12], true)) {
            $candidate = $digits;
        } else {
            $local = str_starts_with($digits, '0') ? substr($digits, 1) : $digits;
            $candidate = '20'.$local;
        }
        if (! in_array(strlen($candidate), [11, 12], true)) {
            return '';
        }
        $national = substr($candidate, 2);
        if (strlen($national) === 10 && in_array(substr($national, 0, 2), ['10', '11', '12', '15'], true)) {
            return 'mobile';
        }
        if (strlen($national) === 9 && str_contains('23456789', $national[0])) {
            return 'landline';
        }

        return '';
    }
}
