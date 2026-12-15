<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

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
        $byEmailAndIp = fn (Request $request) => strtolower(trim((string) $request->input('email', ''))).'|'.$request->ip();

        RateLimiter::for('forgot-password', fn (Request $request) => Limit::perMinute(5)->by($byEmailAndIp($request)));
        RateLimiter::for('verify-reset-code', fn (Request $request) => Limit::perMinute(10)->by($byEmailAndIp($request)));
        RateLimiter::for('reset-password', fn (Request $request) => Limit::perMinute(5)->by($byEmailAndIp($request)));
    }
}
