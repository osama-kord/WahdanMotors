"""SEO من السيرفر: robots.txt و sitemap.xml حقيقيين، وعنوان ووصف وبيانات منظّمة لكل صفحة عامة.

الزواحف بتاخد الصفحة الأولى من السيرفر، فالعنوان والوصف لازم يكونوا في الـ HTML نفسه.
"""
import html
import json

from django.http import HttpResponse

from .models import SiteContent

SITE_NAME = 'وهدان موتورز'
PUBLIC_ROUTES = ['/', '/services', '/booking', '/contact']
PRIVATE_PREFIXES = ('/admin', '/login', '/forgot', '/invoice', '/quote', '/inspection')
DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']


def base_url(request):
    host = request.get_host()
    scheme = 'http' if host.startswith(('127.', 'localhost')) else 'https'
    return f'{scheme}://{host}'


def is_known_route(path):
    path = '/' + path.strip('/')
    if path in PUBLIC_ROUTES:
        return True
    return any(path == p or path.startswith(p + '/') for p in PRIVATE_PREFIXES)


def is_private(path):
    path = '/' + path.strip('/')
    return any(path == p or path.startswith(p + '/') for p in PRIVATE_PREFIXES)


def robots_txt(request):
    content = SiteContent.get_solo()
    if content.is_published:
        body = ('User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /login\nDisallow: /forgot\nDisallow: /invoice\nDisallow: /quote\nDisallow: /inspection\n'
                f'Disallow: /api/\n\nSitemap: {base_url(request)}/sitemap.xml\n')
    else:
        body = 'User-agent: *\nDisallow: /\n'
    return HttpResponse(body, content_type='text/plain; charset=utf-8')


def sitemap_xml(request):
    base = base_url(request)
    urls = ''.join(f'<url><loc>{base}{p if p != "/" else "/"}</loc></url>' for p in PUBLIC_ROUTES)
    xml = ('<?xml version="1.0" encoding="UTF-8"?>'
           f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>')
    return HttpResponse(xml, content_type='application/xml; charset=utf-8')


def _location():
    from locations.models import Location

    return Location.objects.filter(is_active=True).order_by('sort_order', '-created_at').first()


def route_meta(path, content, location):
    path = '/' + path.strip('/')
    address = location.address_ar if location else ''
    if path == '/':
        return (f'{SITE_NAME} | ورشة صيانة سيارات', content.hero_subtitle_ar or 'احجز ميعاد صيانة سيارتك أونلاين.')
    if path == '/services':
        return (f'خدمات الورشة | {SITE_NAME}', 'شوف خدمات الصيانة واحجز ميعادك أونلاين.')
    if path == '/booking':
        return (f'احجز موعد صيانة | {SITE_NAME}', 'اختار الخدمة والميعاد وهنأكدلك الحجز في أقرب وقت.')
    if path == '/contact':
        desc = f'العنوان: {address}. ' if address else ''
        return (f'الموقع والتواصل | {SITE_NAME}', f'{desc}تواصل معانا أو احجز ميعادك أونلاين.')
    return (SITE_NAME, '')


def json_ld(request, content, location):
    data = {'@context': 'https://schema.org', '@type': 'AutoRepair', 'name': SITE_NAME,
            'url': base_url(request) + '/'}
    if location and location.phone:
        data['telephone'] = location.phone
    if location and location.address_ar:
        data['address'] = {'@type': 'PostalAddress', 'streetAddress': location.address_ar, 'addressCountry': 'EG'}
    if location and location.latitude is not None and location.longitude is not None:
        data['geo'] = {'@type': 'GeoCoordinates', 'latitude': float(location.latitude),
                       'longitude': float(location.longitude)}
    specs = []
    from workshop.models import WorkshopSettings

    for h in WorkshopSettings.get_solo().get_hours():
        if not h.get('closed') and h.get('open') and h.get('close'):
            specs.append({'@type': 'OpeningHoursSpecification', 'dayOfWeek': DAY_NAMES[h['day']],
                          'opens': h['open'], 'closes': h['close']})
    if specs:
        data['openingHoursSpecification'] = specs
    return json.dumps(data, ensure_ascii=False).replace('<', '\\u003c')


def inject_head(index_html, request, status_known):
    """يحط العنوان والوصف وOG وJSON-LD في index.html حسب المسار."""
    path = request.path
    content = SiteContent.get_solo()
    location = _location()
    if not status_known:
        title, desc = (f'الصفحة مش موجودة | {SITE_NAME}', '')
    else:
        title, desc = route_meta(path, content, location)
    esc = html.escape
    tags = []
    if desc:
        tags.append(f'<meta name="description" content="{esc(desc, quote=True)}" />')
    tags.append(f'<meta property="og:title" content="{esc(title, quote=True)}" />')
    if desc:
        tags.append(f'<meta property="og:description" content="{esc(desc, quote=True)}" />')
    tags += ['<meta property="og:type" content="website" />', '<meta property="og:locale" content="ar_EG" />',
             f'<meta property="og:site_name" content="{SITE_NAME}" />']
    if status_known and not is_private(path):
        canonical = base_url(request) + ('/' if path in ('', '/') else '/' + path.strip('/'))
        tags.append(f'<link rel="canonical" href="{esc(canonical, quote=True)}" />')
        tags.append(f'<meta property="og:url" content="{esc(canonical, quote=True)}" />')
        tags.append(f'<script type="application/ld+json">{json_ld(request, content, location)}</script>')
    else:
        tags.append('<meta name="robots" content="noindex, nofollow" />')
    out = index_html.decode('utf-8')
    import re
    out = re.sub(r'<title>.*?</title>', f'<title>{esc(title)}</title>', out, count=1, flags=re.S)
    return out.replace('</head>', '    ' + '\n    '.join(tags) + '\n  </head>', 1).encode('utf-8')
