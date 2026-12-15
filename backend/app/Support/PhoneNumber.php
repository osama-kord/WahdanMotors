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
}
