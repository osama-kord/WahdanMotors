<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class SyncCsrfTokenHeader
{
    public function handle(Request $request, Closure $next): Response
    {
        $token = $request->header('X-CSRFToken');
        if ($token) {
            $request->headers->set('X-CSRF-TOKEN', $token);
        }

        return $next($request);
    }
}
