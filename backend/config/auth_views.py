import json

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.http import require_GET, require_POST

from common.i18n import tr


@require_GET
def csrf(request):
    return JsonResponse({'csrfToken': get_token(request)})


@require_POST
def login_view(request):
    data = json.loads(request.body or '{}')
    user = authenticate(request, username=data.get('username'), password=data.get('password'))
    if user is None or not user.is_staff:
        return JsonResponse({'detail': tr(request, 'بيانات الدخول غير صحيحة', 'Wrong username or password')},
                        status=400)
    login(request, user)
    return JsonResponse({'username': user.username})


@require_POST
def logout_view(request):
    logout(request)
    return JsonResponse({'ok': True})


@require_POST
def register_view(request):
    """التسجيل العام مقفول. الحسابات بتتعمل من إدارة الورشة فقط."""
    return JsonResponse(
        {'detail': tr(request, 'التسجيل العام مقفول. الحسابات بتتعمل من إدارة الورشة فقط.',
                       'Public signup is closed. Accounts are created from the workshop dashboard only.')},
        status=403,
    )


@require_GET
def me(request):
    if request.user.is_authenticated and request.user.is_staff:
        role = 'admin' if request.user.is_superuser else 'staff'
        return JsonResponse({'username': request.user.username, 'role': role})
    return JsonResponse({'detail': tr(request, 'غير مسجل', 'Not signed in')}, status=401)