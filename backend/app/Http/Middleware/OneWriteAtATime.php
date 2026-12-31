<?php

namespace App\Http\Middleware;

use App\Support\UiLang;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * عمليات الكتابة بتمشي بالدور: ضغطتين في نفس اللحظة (دفع، صرف قطعة، فاتورة، حجز) كانوا بيقروا
 * نفس الرصيد قبل ما حد فيهم يكتب، فتتسجل الدفعة مرتين أو المخزن ينزل بالسالب.
 * لازم يشتغل قبل route model binding عشان السجل يتقري بعد ما الدور ييجي.
 */
class OneWriteAtATime
{
    private const WAIT_SECONDS = 15;

    public function handle(Request $request, Closure $next): Response
    {
        // اللي بيكلّم خدمات برّه (تيليجرام وواتساب) بطيء ومبيلمسش فلوس ولا مخزن، فمايوقفش الدور
        if ($request->isMethodSafe()
            || $request->is('api/auth/*', 'api/admin/notifications/*', 'api/admin/send-whatsapp*', 'api/admin/test-whatsapp*')) {
            return $next($request);
        }

        $file = @fopen(storage_path('framework/write.lock'), 'c');
        if ($file === false) {
            return $next($request);
        }

        try {
            $deadline = microtime(true) + self::WAIT_SECONDS;
            while (! flock($file, LOCK_EX | LOCK_NB)) {
                if (microtime(true) >= $deadline) {
                    return response()->json(['detail' => UiLang::tr($request,
                        'السيستم مشغول دلوقتي. استنى ثواني وجرّب تاني.',
                        'The system is busy. Wait a few seconds and try again.')], 503);
                }
                usleep(20000);
            }

            return $next($request);
        } finally {
            fclose($file);
        }
    }
}
