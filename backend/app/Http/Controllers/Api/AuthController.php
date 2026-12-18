<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PasswordResetCode;
use App\Models\RecoveryCode;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\PasswordRules;
use App\Support\RecoveryCodes;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function __construct(private AuditLogger $audit)
    {
    }

    public function csrf(Request $request): JsonResponse
    {
        return response()->json(['csrfToken' => csrf_token()]);
    }

    public function login(Request $request): JsonResponse
    {
        $username = (string) $request->input('username', '');
        $password = (string) $request->input('password', '');

        $user = User::where('username', $username)->first()
            ?? User::where('email', $username)->first();

        if (! $user
            || ! Hash::check($password, $user->password)
            || ! in_array($user->role, ['admin', 'staff'], true)) {
            return response()->json(['detail' => 'بيانات الدخول غير صحيحة'], 400);
        }

        Auth::login($user);
        $request->session()->regenerate();
        $this->audit->log($request, 'login', $user, $user->username);

        return response()->json([
            'username' => $user->username,
            'role' => $user->role,
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(['ok' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        if (! $user || ! in_array($user->role, ['admin', 'staff'], true)) {
            return response()->json(['detail' => 'غير مسجل'], 401);
        }

        return response()->json([
            'username' => $user->username,
            'role' => $user->role,
        ]);
    }

    public function register(Request $request): JsonResponse
    {
        // التسجيل العام مقفول. الحسابات بتتعمل من إدارة الورشة فقط.
        return response()->json([
            'detail' => UiLang::tr(
                $request,
                'التسجيل العام مقفول. الحسابات بتتعمل من إدارة المركز فقط.',
                'Public signup is closed. Accounts are created from the workshop dashboard only.'
            ),
        ], 403);
    }

    public function forgotPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email', 'max:255'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $email = strtolower(trim((string) $request->input('email')));
        $user = User::where('email', $email)->first();

        if ($user && in_array($user->role, ['admin', 'staff'], true)) {
            $recentCount = PasswordResetCode::where('email', $email)
                ->where('created_at', '>=', now()->subHour())
                ->count();

            if ($recentCount < 5) {
                PasswordResetCode::where('email', $email)->delete();

                $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

                PasswordResetCode::create([
                    'email' => $email,
                    'code_hash' => Hash::make($code),
                    'expires_at' => now()->addMinutes(10),
                    'attempts' => 0,
                ]);

                try {
                    Mail::raw(
                        "كود استرجاع كلمة المرور الخاص بك في وهدان موتورز هو: {$code}\n\n"
                        ."الكود صالح لمدة 10 دقائق فقط. إذا لم تطلب استرجاع كلمة المرور، تجاهل هذا الإيميل.",
                        function ($message) use ($email, $code) {
                            $message->to($email)
                                ->subject('كود استرجاع كلمة المرور — وهدان موتورز');
                        }
                    );
                } catch (\Throwable $e) {
                    Log::error('Password reset mail failed: '.$e->getMessage());
                }
            }
        }

        return response()->json([
            'detail' => 'إذا كان الإيميل مسجلًا، فسنرسل لك كود الاسترجاع خلال دقائق.',
        ]);
    }

    public function verifyResetCode(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email', 'max:255'],
            'code' => ['required', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $invalid = fn () => response()->json(['detail' => 'الكود غير صحيح أو منتهٍ'], 400);

        $email = strtolower(trim((string) $request->input('email')));
        $code = trim((string) $request->input('code'));

        if (! preg_match('/^\d{6}$/', $code)) {
            return $invalid();
        }

        $row = PasswordResetCode::where('email', $email)
            ->whereNotNull('code_hash')
            ->orderByDesc('id')
            ->first();

        if (! $row || $row->isExpired() || $row->attempts >= 5) {
            if ($row && $row->isExpired()) {
                $row->delete();
            }

            return $invalid();
        }

        if (! Hash::check($code, $row->code_hash)) {
            $row->increment('attempts');
            if ($row->attempts >= 5) {
                $row->delete();
            }

            return $invalid();
        }

        $token = Str::random(64);
        $row->code_hash = null;
        $row->reset_token_hash = Hash::make($token);
        $row->expires_at = now()->addMinutes(10);
        $row->attempts = 0;
        $row->save();

        return response()->json([
            'reset_token' => $token,
            'expires_in' => 600,
        ]);
    }

    public function resetPassword(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'email' => ['required', 'email', 'max:255'],
            'reset_token' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'password.min' => 'كلمة المرور 8 أحرف على الأقل',
            'password.confirmed' => 'تأكيد كلمة المرور غير مطابق',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $invalid = fn () => response()->json([
            'detail' => 'انتهت جلسة الاسترجاع أو ليست صالحة. اطلب كودًا جديدًا من البداية.',
        ], 400);

        $email = strtolower(trim((string) $request->input('email')));
        $token = (string) $request->input('reset_token');

        $row = PasswordResetCode::where('email', $email)
            ->whereNotNull('reset_token_hash')
            ->orderByDesc('id')
            ->first();

        if (! $row || $row->isExpired() || ! Hash::check($token, $row->reset_token_hash)) {
            return $invalid();
        }

        $user = User::where('email', $email)->first();
        if (! $user) {
            return $invalid();
        }

        $user->password = (string) $request->input('password');
        $user->remember_token = Str::random(60);
        $user->save();

        PasswordResetCode::where('email', $email)->delete();

        if (config('session.driver') === 'database' && Schema::hasTable('sessions')) {
            \Illuminate\Support\Facades\DB::table('sessions')
                ->where('user_id', $user->id)
                ->delete();
        }

        return response()->json(['ok' => true]);
    }

    // ===== حساب المستخدم وكود الاستعادة (نفس نسخة GitHub) =====

    public function account(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($request->isMethod('GET')) {
            return response()->json([
                'username' => $user->username,
                'role' => $user->role,
                'password_min_length' => PasswordRules::MIN_LENGTH,
            ]);
        }

        $lang = UiLang::fromData($request, $request->all());
        $data = $request->all();
        $currentPassword = (string) ($data['current_password'] ?? '');
        $newUsername = trim((string) ($data['username'] ?? ''));
        $newPassword = (string) ($data['password'] ?? '');
        $confirmPassword = (string) ($data['confirm_password'] ?? '');

        $usernameChanged = array_key_exists('username', $data) && $newUsername !== $user->username;
        $passwordChanged = $newPassword !== '';

        $errors = [];
        // كلمة المرور الحالية مطلوبة قبل أي تغيير
        if ($currentPassword === '') {
            $errors['current_password'] = [PasswordRules::err('current_password_required')];
        } elseif (! Hash::check($currentPassword, $user->password)) {
            $errors['current_password'] = [PasswordRules::err('wrong_current_password')];
        }

        if (! $usernameChanged && ! $passwordChanged && ! $errors) {
            $errors['detail'] = [PasswordRules::err('nothing_to_change')];
        }

        if ($usernameChanged) {
            $found = $this->usernameErrors($user, $newUsername);
            if ($found) {
                $errors['username'] = $found;
            }
        }

        if ($passwordChanged) {
            $found = PasswordRules::errorsFor($user, $newPassword, $confirmPassword, $lang);
            if ($found) {
                $errors['password'] = $found;
            }
        }

        if ($errors) {
            return response()->json(['errors' => $errors], 400);
        }

        $before = ['username' => $user->username];
        $changed = [];
        if ($usernameChanged) {
            $user->username = $newUsername;
            $changed[] = 'username';
        }
        if ($passwordChanged) {
            $user->password = $newPassword;
            $changed[] = 'password';
        }
        $user->save();

        $newCode = null;
        if ($passwordChanged) {
            // من غير السطر ده الجلسة الحالية هتتقفل بعد تغيير الباسورد
            $request->session()->put('password_hash_web', $user->password);
            // مع كل تغيير باسورد بنطلع كود استعادة جديد، بيظهر للمستخدم مرة واحدة
            [, $rawCode] = RecoveryCodes::issue($user);
            $newCode = RecoveryCodes::formatCode($rawCode);
        }

        $this->audit->log($request, 'account_update', $user, $user->username, $before, [
            'username' => $user->username,
            'password_changed' => $passwordChanged,
        ]);

        return response()->json([
            'username' => $user->username,
            'changed' => $changed,
            'recovery_code' => $newCode,
        ]);
    }

    /** @return array<int, array{code: string, message: string}> */
    private function usernameErrors(User $user, string $username): array
    {
        if ($username === '') {
            return [PasswordRules::err('username_required')];
        }
        if (mb_strlen($username) > 150) {
            return [PasswordRules::err('username_too_long')];
        }
        if (! preg_match('/^[\w.@+-]+$/u', $username)) {
            return [PasswordRules::err('username_invalid')];
        }
        $taken = User::whereRaw('LOWER(username) = ?', [mb_strtolower($username)])
            ->where('id', '!=', $user->id)
            ->exists();
        if ($taken) {
            return [PasswordRules::err('username_taken')];
        }

        return [];
    }

    public function recoveryStatus(Request $request): JsonResponse
    {
        $row = RecoveryCode::where('user_id', $request->user()->id)->first();

        return response()->json([
            'has_code' => $row !== null,
            'created_at' => $row?->created_at?->toIso8601String(),
            'last_used_at' => $row?->used_at?->toIso8601String(),
        ]);
    }

    public function recoveryIssue(Request $request): JsonResponse
    {
        $user = $request->user();
        $current = (string) $request->input('current_password', '');

        if ($current === '') {
            return response()->json(['errors' => [
                'current_password' => [PasswordRules::err('current_password_required')],
            ]], 400);
        }
        if (! Hash::check($current, $user->password)) {
            return response()->json(['errors' => [
                'current_password' => [PasswordRules::err('wrong_current_password')],
            ]], 400);
        }

        [$row, $raw] = RecoveryCodes::issue($user);
        $this->audit->log($request, 'recovery_issue', $user, $user->username);

        return response()->json([
            'code' => RecoveryCodes::formatCode($raw),
            'created_at' => $row->created_at?->toIso8601String(),
        ]);
    }

    public function recoveryReset(Request $request): JsonResponse
    {
        $data = $request->all();
        $lang = UiLang::fromData($request, $data);
        $username = trim((string) ($data['username'] ?? ''));
        $rawCode = RecoveryCodes::normalize($data['code'] ?? null);
        $password = (string) ($data['password'] ?? '');
        $confirm = (string) ($data['confirm_password'] ?? '');

        $ipKey = 'recovery-attempts:'.($request->ip() ?: 'unknown');
        if ((int) (Cache::get($ipKey) ?? 0) >= RecoveryCodes::IP_MAX_ATTEMPTS) {
            return response()->json(['errors' => [
                'detail' => [PasswordRules::err('too_many_attempts')],
            ]], 429);
        }

        $countIpAttempt = function () use ($ipKey): void {
            try {
                Cache::put($ipKey, (int) (Cache::get($ipKey) ?? 0) + 1, RecoveryCodes::IP_WINDOW_SECONDS);
            } catch (\Throwable) {
                // الكاش مش جزء من الأمان الأساسي
            }
        };

        $user = $username !== ''
            ? User::whereRaw('LOWER(username) = ?', [mb_strtolower($username)])
                ->whereIn('role', ['admin', 'staff'])->first()
            : null;
        $row = $user ? RecoveryCode::where('user_id', $user->id)->first() : null;

        if ($row === null) {
            // نفس الرد ونفس التكلفة تقريبًا لو الاسم مش موجود أو مالوش كود
            RecoveryCodes::dummyCheck($rawCode);
            $countIpAttempt();
            $this->audit->log($request, 'recovery_failed', $user, $username !== '' ? $username : '-',
                objectType: 'user', objectId: $user?->id);

            return response()->json(['errors' => [
                'code' => [PasswordRules::err('invalid_code')],
            ]], 400);
        }

        if ($row->isLocked()) {
            $retry = max(1, $row->locked_until->getTimestamp() - now()->getTimestamp() + 1);

            return response()->json([
                'errors' => ['detail' => [PasswordRules::err('too_many_attempts')]],
                'retry_after' => $retry,
            ], 429);
        }

        if ($rawCode === '' || ! RecoveryCodes::check($row, $rawCode)) {
            $row->failed_attempts++;
            if ($row->failed_attempts >= RecoveryCodes::MAX_FAILED) {
                $row->locked_until = now()->addMinutes(RecoveryCodes::LOCK_MINUTES);
                $row->failed_attempts = 0;
                $action = 'recovery_lock';
            } else {
                $action = 'recovery_failed';
            }
            $row->save();
            $countIpAttempt();
            $this->audit->log($request, $action, $user, $user->username, after: [
                'failed_attempts' => $row->failed_attempts,
                'locked' => $row->isLocked(),
            ], objectType: 'user', objectId: $user->id);

            return response()->json(['errors' => [
                'code' => [PasswordRules::err('invalid_code')],
            ]], 400);
        }

        $found = PasswordRules::errorsFor($user, $password, $confirm, $lang);
        if ($found) {
            return response()->json(['errors' => ['password' => $found]], 400);
        }

        $user->password = $password;
        $user->save();
        [$newRow, $rawNew] = RecoveryCodes::issue($user);
        $newRow->used_at = now();
        $newRow->save();
        $this->audit->log($request, 'recovery_reset', $user, $user->username, objectType: 'user', objectId: $user->id);

        return response()->json([
            'username' => $user->username,
            'code' => RecoveryCodes::formatCode($rawNew),
            'created_at' => $newRow->created_at?->toIso8601String(),
        ]);
    }
}
