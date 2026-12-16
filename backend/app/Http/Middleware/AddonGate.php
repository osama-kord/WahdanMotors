<?php

namespace App\Http\Middleware;

use App\Support\AddonsCatalog;
use App\Support\UiLang;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * بيمنع الوصول لإضافة مقفولة ويرد برسالة واضحة بدل بيانات فاضية أو شاشة مكسورة.
 * gate = 'write': القراءة شغالة والكتابة ممنوعة. gate = 'all': كل حاجة ممنوعة.
 */
class AddonGate
{
    public function handle(Request $request, Closure $next): Response
    {
        $key = AddonsCatalog::addonForPath($request->path());
        if ($key !== null && ! AddonsCatalog::enabled($key)) {
            $spec = AddonsCatalog::spec($key);
            $safe = in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);
            if (! ($spec['gate'] === 'write' && $safe)) {
                return response()->json([
                    'detail' => UiLang::tr($request,
                        "إضافة «{$spec['ar']}» مقفولة. شغّلها من الإعدادات الأول.",
                        "The “{$spec['en']}” add-on is off. Turn it on from Settings first."),
                    'code' => 'feature_off',
                    'addon' => $key,
                ], 403);
            }
        }

        return $next($request);
    }
}
