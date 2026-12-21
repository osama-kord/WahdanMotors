<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use App\Services\Backup;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // سجل المراجعة: أي إضافة أو تعديل في البيانات الأساسية بيتسجّل لوحده
        foreach (\App\Observers\AuditTrail::models() as $model) {
            $model::observe(\App\Observers\AuditTrail::class);
        }

        $byEmailAndIp = fn (Request $request) => strtolower(trim((string) ($request->input('login') ?? $request->input('email', '')))).'|'.$request->ip();

        // البحث عن الحساب في «نسيت كلمة المرور»: يمنع تجربة إيميلات كتير ورا بعض
        RateLimiter::for('find-account', fn (Request $request) => [
            Limit::perMinute(10)->by('find-account|'.$request->ip()),
            Limit::perHour(40)->by('find-account-hour|'.$request->ip()),
        ]);

        RateLimiter::for('forgot-password', fn (Request $request) => Limit::perMinute(5)->by($byEmailAndIp($request)));
        RateLimiter::for('verify-reset-code', fn (Request $request) => Limit::perMinute(10)->by($byEmailAndIp($request)));
        RateLimiter::for('reset-password', fn (Request $request) => Limit::perMinute(5)->by($byEmailAndIp($request)));

        // تخمين كلمة السر: 5 محاولات في الدقيقة لنفس الحساب من نفس الجهاز، و30 للجهاز كله
        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by(strtolower(trim((string) $request->input('username', ''))).'|'.$request->ip()),
            Limit::perMinute(30)->by('login-ip|'.$request->ip()),
        ]);
        // الحجز العام: يمنع إغراق الورشة بحجوزات وهمية من نفس الجهاز
        RateLimiter::for('public-booking', fn (Request $request) => [
            Limit::perMinute(5)->by('booking|'.$request->ip()),
            Limit::perHour(20)->by('booking-hour|'.$request->ip()),
        ]);

        // نسخة احتياطية يومية بعد ما الرد يوصل (الاستضافة مفيهاش cron)
        if (! $this->app->runningInConsole() && ! $this->app->runningUnitTests()) {
            $this->app->terminating(fn () => $this->app->make(Backup::class)->ensureDaily());
        }
    }
}
