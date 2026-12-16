<?php

namespace App\Support;

use App\Models\RecoveryCode;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

/**
 * توليد كود الاستعادة والتحقق منه — نفس recovery/codes.py.
 * الكود بيظهر مرة واحدة، والمحفوظ منه هاش بس.
 */
class RecoveryCodes
{
    public const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    public const LENGTH = 25;

    public const GROUP = 5;

    public const MAX_FAILED = 5;

    public const LOCK_MINUTES = 15;

    public const IP_MAX_ATTEMPTS = 20;

    public const IP_WINDOW_SECONDS = 3600;

    private static ?string $dummyHash = null;

    public static function generate(): string
    {
        $alphabet = self::ALPHABET;
        $code = '';
        for ($i = 0; $i < self::LENGTH; $i++) {
            $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
        }

        return $code;
    }

    public static function formatCode(string $raw): string
    {
        return implode('-', str_split($raw, self::GROUP));
    }

    public static function normalize(mixed $value): string
    {
        $upper = strtoupper((string) ($value ?? ''));
        $out = '';
        for ($i = 0; $i < strlen($upper); $i++) {
            if (str_contains(self::ALPHABET, $upper[$i])) {
                $out .= $upper[$i];
            }
        }

        return $out;
    }

    /** @return array{0: RecoveryCode, 1: string} الصف والكود الخام */
    public static function issue(User $user): array
    {
        $raw = self::generate();
        $row = RecoveryCode::where('user_id', $user->id)->first() ?: new RecoveryCode(['user_id' => $user->id]);
        $row->code_hash = Hash::make($raw);
        $row->created_at = now();
        $row->failed_attempts = 0;
        $row->locked_until = null;
        $row->save();

        return [$row, $raw];
    }

    public static function check(RecoveryCode $row, string $raw): bool
    {
        return Hash::check($raw, $row->code_hash);
    }

    public static function dummyCheck(string $raw): void
    {
        self::$dummyHash ??= Hash::make('recovery-code-placeholder');
        Hash::check($raw !== '' ? $raw : 'x', self::$dummyHash);
    }
}
