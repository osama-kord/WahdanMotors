"""قواعد كلمة المرور المشتركة بين شاشة حسابي وصفحة استعادة كلمة المرور."""

from django.contrib.auth import password_validation
from django.core.exceptions import ValidationError
from django.utils import translation


def err(code, message=''):
    """كود الخطأ للواجهة (تترجمه للغتها) + نص Django المترجم كاحتياطي."""
    return {'code': code, 'message': message}


def password_errors(user, password, confirm='', lang='ar'):
    """تحقق Django نفسه + تأكيد كلمة المرور + إنها مختلفة عن الحالية."""
    found = []
    with translation.override(lang):
        if confirm and confirm != password:
            found.append(err('password_mismatch'))
        try:
            password_validation.validate_password(password, user)
        except ValidationError as exc:
            for item in exc.error_list:
                found.append(err(item.code, str(item.message)))
    if not found and user is not None and user.check_password(password):
        found.append(err('password_unchanged'))
    return found
