"""كود الاستعادة: عرض حالته، إصدار كود جديد، واستخدامه لإعادة تعيين كلمة المرور."""

import json

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.http import require_GET, require_POST

from audit import logger as audit
from audit.models import AuditLog
from common.passwords import err, password_errors

from . import codes
from .models import RecoveryCode


def _payload(request):
    try:
        data = json.loads(request.body or '{}')
    except (TypeError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _lang(request, data):
    raw = str((data or {}).get('lang') or request.headers.get('Accept-Language') or '').strip().lower()
    return 'en' if raw.startswith('en') else 'ar'


def _client_ip(request):
    forwarded = request.headers.get('X-Forwarded-For', '')
    ip = forwarded.split(',')[0].strip() if forwarded else ''
    return ip or request.META.get('REMOTE_ADDR', '') or 'unknown'


def _ip_key(request):
    return f'recovery-attempts:{_client_ip(request)}'


def _ip_blocked(request):
    return int(cache.get(_ip_key(request), 0)) >= codes.IP_MAX_ATTEMPTS


def _count_ip_attempt(request):
    try:
        cache.set(_ip_key(request), int(cache.get(_ip_key(request), 0)) + 1, codes.IP_WINDOW_SECONDS)
    except Exception:  # pragma: no cover - الكاش مش جزء من الأمان الأساسي
        pass


def _is_staff(user):
    return bool(user and user.is_authenticated and user.is_staff)


@require_GET
def status_view(request):
    """حالة كود الاستعادة للمستخدم المسجل: موجود ولا لأ، وامتى اتعمل."""
    if not _is_staff(request.user):
        return JsonResponse({'detail': 'يلزم تسجيل الدخول'}, status=401)
    row = RecoveryCode.objects.filter(user=request.user).first()
    return JsonResponse({
        'has_code': bool(row),
        'created_at': row.created_at if row else None,
        'last_used_at': row.used_at if row else None,
    })


@require_POST
def issue_view(request):
    """كود جديد من غير ما يغيّر كلمة المرور. بيطلب كلمة المرور الحالية."""
    user = request.user
    if not _is_staff(user):
        return JsonResponse({'detail': 'يلزم تسجيل الدخول'}, status=401)
    data = _payload(request)
    if data is None:
        return JsonResponse({'detail': 'بيانات غير صحيحة'}, status=400)

    current = str(data.get('current_password') or '')
    if not current:
        return JsonResponse({'errors': {'current_password': [err('current_password_required')]}}, status=400)
    if not user.check_password(current):
        return JsonResponse({'errors': {'current_password': [err('wrong_current_password')]}}, status=400)

    row, raw = codes.issue(user)
    audit.log(request, AuditLog.Action.RECOVERY_ISSUE, user, label=user.username)
    return JsonResponse({'code': codes.format_code(raw), 'created_at': row.created_at})


@require_POST
def reset_view(request):
    """صفحة "نسيت كلمة المرور": اسم المستخدم + كود الاستعادة + كلمة مرور جديدة."""
    data = _payload(request)
    if data is None:
        return JsonResponse({'detail': 'بيانات غير صحيحة'}, status=400)

    lang = _lang(request, data)
    username = str(data.get('username') or '').strip()
    raw_code = codes.normalize(data.get('code'))
    password = str(data.get('password') or '')
    confirm = str(data.get('confirm_password') or '')

    if _ip_blocked(request):
        return JsonResponse({'errors': {'detail': [err('too_many_attempts')]}}, status=429)

    User = get_user_model()
    user = User.objects.filter(username__iexact=username, is_staff=True).first() if username else None
    row = RecoveryCode.objects.filter(user=user).first() if user else None

    if row is None:
        # نفس الرد ونفس التكلفة تقريبًا لو الاسم مش موجود أو مالوش كود
        codes.dummy_check(raw_code)
        _count_ip_attempt(request)
        audit.log(request, AuditLog.Action.RECOVERY_FAILED, user, label=username or '-',
                  object_type='user', object_id=getattr(user, 'pk', None))
        return JsonResponse({'errors': {'code': [err('invalid_code')]}}, status=400)

    now = timezone.now()
    if row.is_locked(now):
        retry = int((row.locked_until - now).total_seconds()) + 1
        return JsonResponse({'errors': {'detail': [err('too_many_attempts')]}, 'retry_after': retry}, status=429)

    if not raw_code or not codes.check(row, raw_code):
        row.failed_attempts += 1
        if row.failed_attempts >= codes.MAX_FAILED:
            row.locked_until = now + codes.lock_window()
            row.failed_attempts = 0
            action = AuditLog.Action.RECOVERY_LOCK
        else:
            action = AuditLog.Action.RECOVERY_FAILED
        row.save(update_fields=['failed_attempts', 'locked_until'])
        _count_ip_attempt(request)
        audit.log(request, action, user, label=user.username, object_type='user', object_id=user.pk,
                  after={'failed_attempts': row.failed_attempts, 'locked': row.is_locked(now)})
        return JsonResponse({'errors': {'code': [err('invalid_code')]}}, status=400)

    found = password_errors(user, password, confirm, lang)
    if found:
        return JsonResponse({'errors': {'password': found}}, status=400)

    user.set_password(password)
    user.save()
    new_row, raw_new = codes.issue(user)
    RecoveryCode.objects.filter(pk=new_row.pk).update(used_at=now)
    audit.log(request, AuditLog.Action.RECOVERY_RESET, user, label=user.username,
              object_type='user', object_id=user.pk)
    return JsonResponse({
        'username': user.username,
        'code': codes.format_code(raw_new),
        'created_at': new_row.created_at,
    })
