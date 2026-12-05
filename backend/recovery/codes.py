"""توليد كود الاستعادة والتحقق منه. الكود بيظهر مرة واحدة، والمحفوظ منه هاش بس."""

import secrets
from datetime import timedelta

from django.contrib.auth.hashers import check_password as check_hash
from django.contrib.auth.hashers import make_password
from django.utils import timezone

# من غير I و O و 0 و 1 عشان ما يتلخبطوش مع بعض وقت الكتابة
ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
LENGTH = 25
GROUP = 5
MAX_FAILED = 5
LOCK_MINUTES = 15
IP_MAX_ATTEMPTS = 20
IP_WINDOW_SECONDS = 3600

_DUMMY_HASH = None


def generate():
    return ''.join(secrets.choice(ALPHABET) for _ in range(LENGTH))


def format_code(raw):
    return '-'.join(raw[i:i + GROUP] for i in range(0, len(raw), GROUP))


def normalize(value):
    """بيشيل المسافات والشرطات والحروف الصغيرة، ويقبل الكود بأي شكل اتكتب بيه."""
    return ''.join(ch for ch in str(value or '').upper() if ch in ALPHABET)


def issue(user):
    """كود جديد للمستخدم (بيستبدل القديم). بيرجع الصف والكود الخام."""
    from .models import RecoveryCode
    raw = generate()
    row = RecoveryCode.objects.filter(user=user).first() or RecoveryCode(user=user)
    row.code_hash = make_password(raw)
    row.created_at = timezone.now()
    row.failed_attempts = 0
    row.locked_until = None
    row.save()
    return row, raw


def check(row, raw):
    return check_hash(raw, row.code_hash)


def dummy_check(raw):
    """لما الحساب مش موجود: نفس تكلفة التحقق تقريبًا، عشان ما نسرّبش إذا الاسم متسجل ولا لأ."""
    global _DUMMY_HASH
    if _DUMMY_HASH is None:
        _DUMMY_HASH = make_password('recovery-code-placeholder')
    check_hash(raw or 'x', _DUMMY_HASH)


def lock_window():
    return timedelta(minutes=LOCK_MINUTES)
