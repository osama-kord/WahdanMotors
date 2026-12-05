import json

from django.conf import settings
from django.contrib.auth import (authenticate, get_user_model, login, logout, password_validation,
                                 update_session_auth_hash)
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.core.exceptions import ValidationError
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.utils import translation
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from audit import logger as audit
from audit.models import AuditLog


@require_GET
def csrf(request):
    return JsonResponse({'csrfToken': get_token(request)})


@require_POST
def login_view(request):
    data = json.loads(request.body or '{}')
    user = authenticate(request, username=data.get('username'), password=data.get('password'))
    if user is None or not user.is_staff:
        return JsonResponse({'detail': 'بيانات الدخول غير صحيحة'}, status=400)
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
        {'detail': 'التسجيل العام مقفول. الحسابات بتتعمل من إدارة الورشة فقط.'},
        status=403,
    )


@require_GET
def me(request):
    if request.user.is_authenticated and request.user.is_staff:
        role = 'admin' if request.user.is_superuser else 'staff'
        return JsonResponse({'username': request.user.username, 'role': role})
    return JsonResponse({'detail': 'غير مسجل'}, status=401)


def _min_password_length():
    """أقل طول لكلمة المرور من إعدادات Django نفسها، عشان الشاشة تقوله للمستخدم."""
    for backend in settings.AUTH_PASSWORD_VALIDATORS:
        if backend['NAME'].endswith('MinimumLengthValidator'):
            return int(backend.get('OPTIONS', {}).get('min_length', 8))
    return 8


def _lang(request, data):
    """لغة الشاشة: الواجهة بتبعت lang، ولو مبعتتهوش بنقرأ Accept-Language، والافتراضي عربي."""
    raw = str((data or {}).get('lang') or request.headers.get('Accept-Language') or '').strip().lower()
    return 'en' if raw.startswith('en') else 'ar'


def _err(code, message=''):
    """كود الخطأ للواجهة (تترجمه للغتها) + نص Django المترجم كاحتياطي."""
    return {'code': code, 'message': message}


def _username_errors(user, username):
    """نفس قواعد اسم المستخدم في Django: مش فاضي، الطول، الحروف المسموحة، ومش مكرر."""
    User = get_user_model()
    max_length = User._meta.get_field('username').max_length
    if not username:
        return [_err('username_required')]
    out = []
    if len(username) > max_length:
        out.append(_err('username_too_long'))
        return out
    try:
        UnicodeUsernameValidator()(username)
    except ValidationError as exc:
        out.append(_err('username_invalid', ' '.join(exc.messages)))
        return out
    if User.objects.filter(username__iexact=username).exclude(pk=user.pk).exists():
        out.append(_err('username_taken'))
    return out


def _change_account(request):
    user = request.user
    try:
        data = json.loads(request.body or '{}')
    except (TypeError, ValueError):
        return JsonResponse({'detail': 'بيانات غير صحيحة'}, status=400)
    if not isinstance(data, dict):
        return JsonResponse({'detail': 'بيانات غير صحيحة'}, status=400)

    lang = _lang(request, data)
    current_password = str(data.get('current_password') or '')
    new_username = str(data.get('username') or '').strip()
    new_password = str(data.get('password') or '')
    confirm_password = str(data.get('confirm_password') or '')

    # لو الحقل مش مبعوت خالص يبقى المستخدم مش عايز يغيّره
    username_changed = 'username' in data and new_username != user.username
    password_changed = bool(new_password)

    errors = {}
    with translation.override(lang):
        # كلمة المرور الحالية مطلوبة قبل أي تغيير
        if not current_password:
            errors['current_password'] = [_err('current_password_required')]
        elif not user.check_password(current_password):
            errors['current_password'] = [_err('wrong_current_password')]

        if not username_changed and not password_changed and not errors:
            errors['detail'] = [_err('nothing_to_change')]

        if username_changed:
            found = _username_errors(user, new_username)
            if found:
                errors['username'] = found

        if password_changed:
            found = []
            if confirm_password and confirm_password != new_password:
                found.append(_err('password_mismatch'))
            try:
                password_validation.validate_password(new_password, user)
            except ValidationError as exc:
                for item in exc.error_list:
                    found.append(_err(item.code, str(item.message)))
            if not found and user.check_password(new_password):
                found.append(_err('password_unchanged'))
            if found:
                errors['password'] = found

    if errors:
        return JsonResponse({'errors': errors}, status=400)

    before = {'username': user.username}
    changed = []
    if username_changed:
        user.username = new_username
        changed.append('username')
    if password_changed:
        user.set_password(new_password)
        changed.append('password')
    user.save()
    if password_changed:
        # من غير السطر ده الجلسة الحالية هتتقفل بعد تغيير الباسورد
        update_session_auth_hash(request, user)
    audit.log(request, AuditLog.Action.ACCOUNT_UPDATE, user, label=user.username,
              before=before, after={'username': user.username, 'password_changed': password_changed})
    return JsonResponse({'username': user.username, 'changed': changed})


@require_http_methods(['GET', 'POST'])
def account_view(request):
    """حساب المستخدم المسجل: يقرأ اسمه، أو يغيّر اسم المستخدم وكلمة المرور بتاعته هو بس."""
    if not (request.user.is_authenticated and request.user.is_staff):
        return JsonResponse({'detail': 'يلزم تسجيل الدخول'}, status=401)
    if request.method == 'GET':
        return JsonResponse({
            'username': request.user.username,
            'role': 'admin' if request.user.is_superuser else 'staff',
            'password_min_length': _min_password_length(),
        })
    return _change_account(request)
