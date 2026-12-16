<?php

namespace App\Support;

/** تنسيق الفلوس: رقمين عشريين كنص، زي Decimal في نسخة Django. */
class Money
{
    public static function fmt(mixed $value): string
    {
        return number_format((float) ($value ?? 0), 2, '.', '');
    }

    public static function mul(mixed $a, mixed $b): string
    {
        return self::fmt((float) $a * (float) $b);
    }

    public static function add(mixed ...$values): string
    {
        $sum = 0.0;
        foreach ($values as $value) {
            $sum += (float) ($value ?? 0);
        }

        return self::fmt($sum);
    }

    public static function sub(mixed $a, mixed $b): string
    {
        return self::fmt((float) $a - (float) $b);
    }

    public static function cmp(mixed $a, mixed $b): int
    {
        return (float) $a <=> (float) $b;
    }
}
