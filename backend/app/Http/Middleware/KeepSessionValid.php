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
    /** اللي ماختارش «خليني مسجّل دخول» بيخرج بعد 12 ساعة من غير استخدام، حتى لو المتصفح رجّع الجلسة */
    private const BROWSER_ONLY_IDLE = 12 * 3600;

    public function handle(Request $request, Closure $next): Response
    {
        $user = Auth::user();
        if ($user) {
            $mark = $request->session()->get($this->key($user));
            $idle = $request->session()->get('browser_only')
                && time() - (int) $request->session()->get('last_seen', time()) > self::BROWSER_ONLY_IDLE;
            if ($idle || $user->isDisabled() || ($mark !== null && ! hash_equals($mark, $this->mark($user->password)))) {
                Auth::logoutCurrentDevice();
                $request->session()->invalidate();
                $request->session()->regenerateToken();
            }
        }

        $response = $next($request);

        // بعد الطلب: عشان الدخول وتغيير كلمة المرور يتسجلوا بالقيمة الجديدة
        if ($user = Auth::user()) {
            $request->session()->put($this->key($user), $this->mark($user->password));
            $request->session()->put('last_seen', time());
            // الكوكي بيتكتب بعد كده في StartSession: من غير تاريخ انتهاء = بيتمسح مع قفل المتصفح
            config(['session.expire_on_close' => (bool) $request->session()->get('browser_only')]);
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
