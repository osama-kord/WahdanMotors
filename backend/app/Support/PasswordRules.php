<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Hash;

/**
 * قواعد كلمة المرور المشتركة — نفس common/passwords.py + validators بتوع Django
 * (تشابه مع البيانات، أقل طول 8، مش شائعة، مش أرقام بس).
 */
class PasswordRules
{
    public const MIN_LENGTH = 8;

    /** @var array<string, true>|null */
    private static ?array $commonPasswords = null;

    public static function err(string $code, string $message = ''): array
    {
        return ['code' => $code, 'message' => $message];
    }

    /**
     * @return array<int, array{code: string, message: string}>
     */
    public static function errorsFor(?User $user, string $password, string $confirm = '', string $lang = 'ar', bool $allowCurrent = false): array
    {
        $en = $lang === 'en';
        $found = [];

        if ($confirm !== '' && $confirm !== $password) {
            $found[] = self::err('password_mismatch', $en ? 'The two password fields didn’t match.' : 'كلمتا المرور غير متطابقتين.');
        }

        // التشابه مع بيانات المستخدم
        if ($user !== null && self::isSimilar($password, $user)) {
            $name = $en ? 'username' : 'اسم المستخدم';
            $found[] = self::err(
                'password_too_similar',
                $en ? "The password is too similar to the {$name}." : 'كلمة المرور قريبة جدًا من اسم المستخدم.'
            );
        }

        // أقل طول
        if (mb_strlen($password) < self::MIN_LENGTH) {
            $found[] = self::err(
                'password_too_short',
                $en
                    ? 'This password is too short. It must contain at least '.self::MIN_LENGTH.' characters.'
                    : 'هذه كلمة المرور قصيرة جدًا. يجب أن تحتوي على '.self::MIN_LENGTH.' أحرف على الأقل.'
            );
        }

        // مش شائعة
        if (self::isCommon($password)) {
            $found[] = self::err(
                'password_too_common',
                $en ? 'This password is too common.' : 'كلمة المرور هذه شائعة جدًا.'
            );
        }

        // مش أرقام بس
        if ($password !== '' && ctype_digit($password)) {
            $found[] = self::err(
                'password_entirely_numeric',
                $en ? 'This password is entirely numeric.' : 'كلمة المرور هذه كلها أرقام.'
            );
        }

        if (! $allowCurrent && ! $found && $user !== null && Hash::check($password, $user->password)) {
            $found[] = self::err(
                'password_unchanged',
                $en ? 'The new password must be different from the current one.' : 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية.'
            );
        }

        return $found;
    }

    private static function isSimilar(string $password, User $user): bool
    {
        if ($password === '') {
            return false;
        }
        $passwordLower = mb_strtolower($password);
        foreach ([$user->username, $user->email, $user->name] as $value) {
            if (! $value) {
                continue;
            }
            $parts = preg_split('/\W+/u', (string) $value) ?: [];
            $parts[] = (string) $value;
            foreach ($parts as $part) {
                $candidate = mb_strtolower($part);
                if ($candidate === '') {
                    continue;
                }
                // quick_ratio بتاع difflib: حد أعلى مبني على عدّ الحروف المشتركة
                $matches = self::charIntersectionCount($passwordLower, $candidate);
                $lengths = mb_strlen($passwordLower) + mb_strlen($candidate);
                if ($lengths === 0 || (2.0 * $matches / $lengths) >= 0.7) {
                    return true;
                }
            }
        }

        return false;
    }

    private static function charIntersectionCount(string $a, string $b): int
    {
        $counts = [];
        foreach (mb_str_split($a) as $ch) {
            $counts[$ch] = ($counts[$ch] ?? 0) + 1;
        }
        $matches = 0;
        foreach (mb_str_split($b) as $ch) {
            if (! empty($counts[$ch])) {
                $counts[$ch]--;
                $matches++;
            }
        }

        return $matches;
    }

    private static function isCommon(string $password): bool
    {
        if (self::$commonPasswords === null) {
            self::$commonPasswords = [];
            $path = resource_path('data/common-passwords.txt');
            if (is_file($path)) {
                foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
                    self::$commonPasswords[strtolower(trim($line))] = true;
                }
            }
        }

        return isset(self::$commonPasswords[strtolower(trim($password))]);
    }
}
