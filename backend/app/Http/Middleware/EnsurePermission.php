<?php

namespace App\Http\Middleware;

use App\Support\Permissions;
use App\Support\UiLang;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** كل مسارات /api/admin/: لازم حساب شغال، ومعاه صلاحية القسم (شوف Permissions). */
class EnsurePermission
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (! $user || ! in_array($user->role, ['admin', 'staff'], true)) {
            return response()->json(['detail' => UiLang::tr($request, 'يلزم تسجيل الدخول', 'Please sign in')], 403);
        }
        if (! Permissions::allows($user, $request->method(), $request->path())) {
            return response()->json(['detail' => UiLang::tr($request,
                'حسابك مالوش صلاحية على القسم ده. اطلبها من مدير الموقع.',
                'Your account has no access to this section. Ask the site admin for it.')], 403);
        }

        return $next($request);
    }
}
