<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PasswordResetCode;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;

class AuthController extends Controller
{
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
        $validator = Validator::make($request->all(), [
            'username' => ['required', 'string', 'max:150', 'unique:users,username'],
            'email' => ['required', 'email', 'max:255', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:20'],
            'password' => ['required', 'string', 'min:8'],
        ], [
            'username.required' => 'اسم المستخدم مطلوب',
            'username.unique' => 'اسم المستخدم مستخدم من قبل',
            'email.required' => 'الإيميل مطلوب',
            'email.email' => 'إيميل غير صحيح',
            'email.unique' => 'الإيميل مستخدم من قبل',
            'password.required' => 'كلمة المرور مطلوبة',
            'password.min' => 'كلمة المرور 8 أحرف على الأقل',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $data = $validator->validated();

        $user = User::create([
            'name' => $data['username'],
            'username' => $data['username'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'role' => 'staff',
            'password' => $data['password'],
        ]);

        return response()->json([
            'id' => $user->id,
            'username' => $user->username,
            'email' => $user->email,
            'role' => $user->role,
        ], 201);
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
}
