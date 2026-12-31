<?php

use App\Http\Middleware\AddonGate;
use App\Http\Middleware\EnsurePermission;
use App\Http\Middleware\EnsureStaff;
use App\Http\Middleware\KeepSessionValid;
use App\Http\Middleware\OneWriteAtATime;
use App\Http\Middleware\ParseMultipartPatch;
use App\Http\Middleware\SyncCsrfTokenHeader;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use App\Support\UiLang;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Session\TokenMismatchException;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->alias([
            'permission' => EnsurePermission::class,
            'staff' => EnsureStaff::class,
        ]);

        $middleware->web(prepend: [
            OneWriteAtATime::class,
            SyncCsrfTokenHeader::class,
            ParseMultipartPatch::class,
        ]);
        $middleware->web(append: [
            KeepSessionValid::class,
            AddonGate::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api/*') || $request->expectsJson(),
        );

        // Laravel بيحوّل TokenMismatchException لـ HttpException(419) قبل ما يوصل هنا،
        // والواجهة بتجيب توكن جديد وتعيد الطلب لما ترجع 403، فبنرجّعها 403 برسالة واضحة.
        $exceptions->render(function (HttpException $e, Request $request) {
            if (! ($request->is('api/*') || $request->expectsJson())) {
                return null;
            }
            if ($e->getStatusCode() === 419 || $e->getPrevious() instanceof TokenMismatchException) {
                return response()->json(['detail' => 'CSRF token mismatch'], 403);
            }
            if ($e instanceof ThrottleRequestsException || $e->getStatusCode() === 429) {
                $wait = (int) ($e->getHeaders()['Retry-After'] ?? 60);

                return response()->json(['detail' => UiLang::tr($request,
                    "محاولات كتير ورا بعض. استنى {$wait} ثانية وجرّب تاني.",
                    "Too many attempts. Wait {$wait} seconds and try again.")], 429, $e->getHeaders());
            }

            return null;
        });
    })->create();
