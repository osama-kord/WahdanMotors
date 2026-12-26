<?php

namespace App\Http\Controllers;

use App\Models\Location;
use App\Models\SiteContent;
use App\Models\WorkshopSettings;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * بيخدم الواجهة المبنية (ملفات dist) ثم index.html لأي مسار تاني، مع SEO من السيرفر:
 * robots.txt و sitemap.xml حقيقيين، وعنوان ووصف وبيانات منظّمة لكل صفحة عامة —
 * الزواحف بتاخد الصفحة الأولى من السيرفر، فالعنوان والوصف لازم يكونوا في الـ HTML نفسه.
 */
class SpaController extends Controller
{
    private const SITE_NAME = 'وهدان موتورز';

    private const PUBLIC_ROUTES = ['/', '/services', '/offers', '/booking', '/contact'];

    private const PRIVATE_PREFIXES = ['/admin', '/login', '/forgot', '/invoice', '/quote', '/inspection'];

    private const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

    private const MIME = [
        'js' => 'text/javascript; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'html' => 'text/html; charset=utf-8',
        'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'svg' => 'image/svg+xml',
        'webp' => 'image/webp', 'ico' => 'image/x-icon', 'woff' => 'font/woff', 'woff2' => 'font/woff2',
        'webmanifest' => 'application/manifest+json', 'json' => 'application/json', 'txt' => 'text/plain; charset=utf-8',
        'map' => 'application/json',
    ];

    /** مكان ملفات الواجهة المبنية: public (لو اتنسخت هناك) أو ../frontend/dist. */
    private function distRoots(): array
    {
        return array_values(array_unique(array_filter([realpath(public_path()) ?: null, realpath(base_path('../frontend/dist')) ?: null])));
    }

    private function indexFile(): ?string
    {
        foreach ($this->distRoots() as $root) {
            if (is_file($root.DIRECTORY_SEPARATOR.'index.html')) {
                return $root.DIRECTORY_SEPARATOR.'index.html';
            }
        }

        return null;
    }

    private function baseUrl(Request $request): string
    {
        $host = $request->getHttpHost();
        $local = str_starts_with($host, '127.') || str_starts_with($host, 'localhost');

        return ($local ? $request->getScheme() : 'https').'://'.$host;
    }

    private function normalize(string $path): string
    {
        return '/'.trim($path, '/');
    }

    private function isPrivate(string $path): bool
    {
        $path = $this->normalize($path);
        foreach (self::PRIVATE_PREFIXES as $p) {
            if ($path === $p || str_starts_with($path, $p.'/')) {
                return true;
            }
        }

        return false;
    }

    private function isKnown(string $path): bool
    {
        return in_array($this->normalize($path), self::PUBLIC_ROUTES, true) || $this->isPrivate($path);
    }

    public function robots(Request $request): Response
    {
        if (SiteContent::getSolo()->is_published) {
            $body = "User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /login\nDisallow: /forgot\n"
                ."Disallow: /invoice\nDisallow: /quote\nDisallow: /inspection\nDisallow: /api/\n\n"
                .'Sitemap: '.$this->baseUrl($request)."/sitemap.xml\n";
        } else {
            $body = "User-agent: *\nDisallow: /\n";
        }

        return response($body, 200, ['Content-Type' => 'text/plain; charset=utf-8']);
    }

    public function sitemap(Request $request): Response
    {
        $base = $this->baseUrl($request);
        $urls = implode('', array_map(fn ($p) => '<url><loc>'.htmlspecialchars($base.$p, ENT_XML1).'</loc></url>', self::PUBLIC_ROUTES));
        $xml = '<?xml version="1.0" encoding="UTF-8"?>'
            .'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'.$urls.'</urlset>';

        return response($xml, 200, ['Content-Type' => 'application/xml; charset=utf-8']);
    }

    /** ملف ثابت من dist (بعد التأكد إنه جوه المجلد) أو index.html بعنوان ووصف الصفحة. */
    public function serve(Request $request, string $any = ''): Response|BinaryFileResponse
    {
        if ($any !== '') {
            foreach ($this->distRoots() as $root) {
                $candidate = realpath($root.DIRECTORY_SEPARATOR.str_replace('/', DIRECTORY_SEPARATOR, $any));
                if ($candidate && is_file($candidate) && str_starts_with($candidate, $root.DIRECTORY_SEPARATOR)
                    && basename($candidate) !== 'index.php' && ! str_starts_with(basename($candidate), '.')) {
                    $ext = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
                    $response = response()->file($candidate, ['Content-Type' => self::MIME[$ext] ?? 'application/octet-stream']);
                    if (str_starts_with($any, 'assets/')) {
                        // ملفات assets اسمها فيه hash، فتتخزن سنة
                        $response->headers->set('Cache-Control', 'public, max-age=31536000, immutable');
                    }

                    return $response;
                }
            }
            if (preg_match('/\.(js|css|png|jpe?g|svg|ico|woff2?|webp|map|webmanifest|json|txt)$/i', $any)) {
                abort(404);
            }
        }

        $index = $this->indexFile();
        if ($index === null) {
            return response('Frontend not built. Run "npm run build" in frontend/.', 503,
                ['Content-Type' => 'text/plain; charset=utf-8']);
        }
        $path = '/'.$any;
        $known = $this->isKnown($path);
        $html = $this->injectHead((string) file_get_contents($index), $request, $path, $known);

        return response($html, $known ? 200 : 404, [
            'Content-Type' => 'text/html; charset=utf-8',
            'Cache-Control' => 'no-cache',
        ]);
    }

    private function location(): ?Location
    {
        return Location::where('is_active', true)->orderBy('sort_order')->orderByDesc('created_at')->first();
    }

    private function routeMeta(string $path, SiteContent $content, ?Location $location): array
    {
        $path = $this->normalize($path);
        $name = self::SITE_NAME;

        return match ($path) {
            '/' => ["{$name} | مركز صيانة سيارات", $content->hero_subtitle_ar ?: 'احجز ميعاد صيانة سيارتك أونلاين.'],
            '/services' => ["خدمات المركز | {$name}", 'شوف خدمات الصيانة واحجز ميعادك أونلاين.'],
            '/offers' => ["العروض | {$name}", 'عروض وخصومات على خدمات صيانة السيارات لفترة محدودة. احجز العرض أونلاين.'],
            '/booking' => ["احجز موعد صيانة | {$name}", 'اختار الخدمة والميعاد وهنأكدلك الحجز في أقرب وقت.'],
            '/contact' => ["الموقع والتواصل | {$name}",
                ($location?->address_ar ? "العنوان: {$location->address_ar}. " : '').'تواصل معانا أو احجز ميعادك أونلاين.'],
            default => [$name, ''],
        };
    }

    private function shareImage(Request $request, SiteContent $content): string
    {
        return $this->baseUrl($request).($content->imageUrls()['share'] ?? '/og-image.jpg');
    }

    private function jsonLd(Request $request, ?Location $location, SiteContent $content): string
    {
        $data = ['@context' => 'https://schema.org', '@type' => 'AutoRepair', 'name' => self::SITE_NAME,
            'url' => $this->baseUrl($request).'/'];
        $data['image'] = $this->shareImage($request, $content);
        if ($location?->phone) {
            $data['telephone'] = $location->phone;
        }
        if ($location?->facebook_url) {
            $data['sameAs'] = [$location->facebook_url];
        }
        if ($location?->address_ar) {
            $data['address'] = ['@type' => 'PostalAddress', 'streetAddress' => $location->address_ar, 'addressCountry' => 'EG'];
        }
        if ($location && $location->latitude !== null && $location->longitude !== null) {
            $data['geo'] = ['@type' => 'GeoCoordinates', 'latitude' => (float) $location->latitude,
                'longitude' => (float) $location->longitude];
        }
        $specs = [];
        foreach (WorkshopSettings::getSolo()->getHours() as $h) {
            if (empty($h['closed']) && ! empty($h['open']) && ! empty($h['close'])) {
                $specs[] = ['@type' => 'OpeningHoursSpecification', 'dayOfWeek' => self::DAY_NAMES[$h['day']],
                    'opens' => $h['open'], 'closes' => $h['close']];
            }
        }
        if ($specs) {
            $data['openingHoursSpecification'] = $specs;
        }

        return str_replace('<', '\\u003c', json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    /** بيحط العنوان والوصف وOG وJSON-LD في index.html حسب المسار. */
    private function injectHead(string $html, Request $request, string $path, bool $known): string
    {
        try {
            $content = SiteContent::getSolo();
            $location = $this->location();
        } catch (\Throwable) {
            return $html; // قاعدة البيانات مش جاهزة: نرجّع الصفحة زي ما هي بدل ما نوقعها
        }
        [$title, $desc] = $known ? $this->routeMeta($path, $content, $location) : ['الصفحة مش موجودة | '.self::SITE_NAME, ''];
        $e = fn ($s) => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
        $tags = [];
        if ($desc) {
            $tags[] = '<meta name="description" content="'.$e($desc).'" />';
        }
        $tags[] = '<meta property="og:title" content="'.$e($title).'" />';
        if ($desc) {
            $tags[] = '<meta property="og:description" content="'.$e($desc).'" />';
        }
        $tags[] = '<meta property="og:type" content="website" />';
        $tags[] = '<meta property="og:locale" content="ar_EG" />';
        $tags[] = '<meta property="og:site_name" content="'.self::SITE_NAME.'" />';
        // صورة المعاينة لما اللينك يتبعت على واتساب أو فيسبوك (1200×630 دايمًا، واللوحة بتقصّها كده)
        $image = $this->shareImage($request, $content);
        $tags[] = '<meta property="og:image" content="'.$e($image).'" />';
        $tags[] = '<meta property="og:image:width" content="1200" />';
        $tags[] = '<meta property="og:image:height" content="630" />';
        $tags[] = '<meta property="og:image:alt" content="واجهة مركز وهدان موتورز لخدمة السيارات" />';
        $tags[] = '<meta name="twitter:card" content="summary_large_image" />';
        if ($known && ! $this->isPrivate($path)) {
            $norm = $this->normalize($path);
            $canonical = $this->baseUrl($request).($norm === '/' ? '/' : $norm);
            $tags[] = '<link rel="canonical" href="'.$e($canonical).'" />';
            $tags[] = '<meta property="og:url" content="'.$e($canonical).'" />';
            $tags[] = '<script type="application/ld+json">'.$this->jsonLd($request, $location, $content).'</script>';
        } else {
            $tags[] = '<meta name="robots" content="noindex, nofollow" />';
        }
        $images = $content->imageUrls();
        if ($images['icon']) {
            $html = preg_replace('#[ \t]*<link rel="(icon|apple-touch-icon)"[^>]*>\s*#', '', $html);
            $tags[] = '<link rel="icon" href="'.$e($images['icon']).'" />';
            $tags[] = '<link rel="apple-touch-icon" href="'.$e($images['icon']).'" />';
        }
        // الواجهة بتقراها أول ما تفتح، عشان الصورة الأصلية متظهرش لحظة قبل اللي اتغيرت
        $tags[] = '<script type="application/json" id="site-images">'
            .str_replace('<', '\\u003c', json_encode($images, JSON_UNESCAPED_SLASHES)).'</script>';
        $html = preg_replace('#<title>.*?</title>#s', '<title>'.$e($title).'</title>', $html, 1);
        $pos = strpos($html, '</head>');

        return $pos === false ? $html
            : substr_replace($html, '    '.implode("\n    ", $tags)."\n  </head>", $pos, strlen('</head>'));
    }
}
