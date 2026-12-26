<?php

namespace App\Support;

use App\Models\User;

/** شروط اسم المستخدم والإيميل، مشتركة بين «حسابي» و«المستخدمين». $exceptId: الحساب اللي بيتعدّل. */
class AccountRules
{
    /** @return array<int, array{code: string, message: string}> */
    public static function usernameErrors(string $username, ?int $exceptId = null): array
    {
        return match (true) {
            $username === '' => [PasswordRules::err('username_required')],
            mb_strlen($username) > 150 => [PasswordRules::err('username_too_long')],
            ! preg_match('/^[\w.@+-]+$/u', $username) => [PasswordRules::err('username_invalid')],
            self::taken('username', $username, $exceptId) => [PasswordRules::err('username_taken')],
            default => [],
        };
    }

    /** @return array<int, array{code: string, message: string}> */
    public static function emailErrors(string $email, ?int $exceptId = null): array
    {
        return match (true) {
            $email === '' => [PasswordRules::err('email_required')],
            mb_strlen($email) > 255 || ! filter_var($email, FILTER_VALIDATE_EMAIL) => [PasswordRules::err('email_invalid')],
            self::taken('email', $email, $exceptId) => [PasswordRules::err('email_taken')],
            default => [],
        };
    }

    private static function taken(string $column, string $value, ?int $exceptId): bool
    {
        return User::whereRaw("LOWER({$column}) = ?", [mb_strtolower($value)])
            ->when($exceptId !== null, fn ($q) => $q->where('id', '!=', $exceptId))
            ->exists();
    }
}
