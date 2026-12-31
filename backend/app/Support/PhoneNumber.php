<?php

namespace App\Support;

class PhoneNumber
{
    /** الأرقام بس، والأرقام العربي (٠١٠) بتتحول، وأي رموز منسوخة مع الرقم بتتشال. */
    private static function digits(?string $phone): string
    {
        $latin = strtr((string) $phone, array_combine(
            ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩', '۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'],
            [...range('0', '9'), ...range('0', '9')]));

        return preg_replace('/\D/', '', $latin) ?? '';
    }

    /** الرقم المصري من غير كود البلد والصفر (1012345678)، أو '' لو مش رقم مصري صحيح. */
    private static function national(?string $phone): string
    {
        $digits = self::digits($phone);
        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, '20') && in_array(strlen($digits), [11, 12], true)) {
            $national = substr($digits, 2);
        } else {
            $national = str_starts_with($digits, '0') ? substr($digits, 1) : $digits;
        }

        return match (true) {
            strlen($national) === 10 && in_array(substr($national, 0, 2), ['10', '11', '12', '15'], true) => $national,
            strlen($national) === 9 && str_contains('23456789', $national[0]) => $national,
            default => '',
        };
    }

    /** الشكل اللي بيتخزن: 01012345678، مهما اتكتب (+20 أو 0020 أو بمسافات أو بأرقام عربي). */
    public static function clean(?string $phone): string
    {
        $national = self::national($phone);

        return $national !== '' ? '0'.$national : self::digits($phone);
    }

    /** كل الأشكال اللي نفس الرقم ممكن يكون متخزن بيها من قبل كده، للبحث عن المكرر. */
    public static function variants(?string $phone): array
    {
        $national = self::national($phone);

        return $national === '' ? [self::clean($phone)]
            : ['0'.$national, '+20'.$national, '20'.$national, '0020'.$national, $national];
    }

    public static function isValid(?string $phone): bool
    {
        // حروف مع الرقم يبقى غلطة كتابة، مش رقم
        return ! preg_match('/\p{L}/u', (string) $phone) && strlen(self::clean($phone)) >= 10;
    }

    /** mobile / landline / '' */
    public static function kind(?string $phone): string
    {
        return match (strlen(self::national($phone))) {
            10 => 'mobile',
            9 => 'landline',
            default => '',
        };
    }
}
