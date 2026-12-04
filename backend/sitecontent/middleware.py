from .models import SiteContent


class NoIndexUntilPublishedMiddleware:
    """لحد ما صاحب الورشة يشغّل "الموقع جاهز للنشر"، كل رد فيه X-Robots-Tag: noindex."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if not SiteContent.get_solo().is_published:
            response['X-Robots-Tag'] = 'noindex, nofollow'
        return response
