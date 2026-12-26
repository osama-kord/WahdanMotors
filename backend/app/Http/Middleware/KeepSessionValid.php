<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

/**
 * بيربط كل جلسة بكلمة المرور اللي اتعملت بيها: لما كلمة المرور تتغير، أو الحساب يتوقف،
 * كل الأجهزة التانية بتخرج مع أول طلب. (شغال مع أي SESSION_DRIVER، والجهاز اللي غيّرها بيفضل داخل.)
 * الطلب نفسه بيكمّل كزائر، فصفحات الموقع العامة مبتتأثرش.
 */
class KeepSessionValid
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = Auth::user();
        if ($user) {
            $mark = $request->session()->get($this->key($user));
            if ($user->isDisabled() || ($mark !== null && ! hash_equals($mark, $this->mark($user->password)))) {
                Auth::logoutCurrentDevice();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        $response = $next($request);

        // بعد الطلب: عشان الدخول وتغيير كلمة المرور يتسجلوا بالقيمة الجديدة
        if ($user = Auth::user()) {
            $request->session()->put($this->key($user), $this->mark($user->password));
        }

        return $response;
    }

    private function key(User $user): string
    {
        return 'auth_password_mark_'.$user->getKey();
    }

    private function mark(string $passwordHash): string
    {
        return hash_hmac('sha256', $passwordHash, (string) config('app.key'));
    }
}
