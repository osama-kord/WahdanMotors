"""أرقام التليفون: مصدر واحد للتطبيع والتحقق.

كل رقم بنخزنه مصري وبشكل واحد بس: +20XXXXXXXXXX
  موبايل: +20 + 10 أرقام تبدأ بـ 10 / 11 / 12 / 15   مثال: +201012345678
  أرضي:   +20 + 9 أرقام تبدأ بـ 2..9                  مثال: +20233445566

المدخل ممكن ييجي بأي شكل معقول: 01012345678، 1012345678، +201012345678،
00201012345678، وبمسافات أو شرطات. كله بيتحول للشكل القانوني قبل الحفظ.
"""
import re

COUNTRY_CODE = '20'
MOBILE_PREFIXES = ('10', '11', '12', '15')
LANDLINE_FIRST_DIGITS = '23456789'

REQUIRED_MESSAGE = 'رقم الموبايل مطلوب'
INVALID_MESSAGE = 'اكتب رقم مصري صحيح — مثال: 01012345678 أو +201012345678'
REQUIRED_MESSAGE_EN = 'Phone number is required'
INVALID_MESSAGE_EN = 'Write a valid Egyptian number — example: 01012345678 or +201012345678'


class InvalidPhone(ValueError):
    """الرقم مش رقم مصري صحيح."""


def normalize_phone(raw):
    """يرجّع +20XXXXXXXXXX، أو '' لو الرقم مش بطول مصري معقول.

    مابيخترعش أرقام: اللي مش بطول 9 أو 10 أرقام بعد كود الدولة بيرجع فاضي.
    """
    digits = re.sub(r'\D', '', str(raw or ''))
    if not digits:
        return ''
    if digits.startswith('00'):
        digits = digits[2:]
    if digits.startswith(COUNTRY_CODE) and len(digits) in (11, 12):
        candidate = digits
    else:
        local = digits[1:] if digits.startswith('0') else digits
        candidate = COUNTRY_CODE + local
    if len(candidate) not in (11, 12):
        return ''
    canonical = '+' + candidate
    if not phone_kind(canonical):
        return ''
    return canonical


def phone_kind(canonical):
    """mobile / landline / '' — الفرق في الجزء اللي بعد +20."""
    if not canonical or not str(canonical).startswith('+'):
        return ''
    national = str(canonical)[3:]
    if len(national) == 10 and national[:2] in MOBILE_PREFIXES:
        return 'mobile'
    if len(national) == 9 and national[0] in LANDLINE_FIRST_DIGITS:
        return 'landline'
    return ''


def is_mobile(canonical):
    return phone_kind(canonical) == 'mobile'


def is_landline(canonical):
    return phone_kind(canonical) == 'landline'


def wa_digits(canonical):
    """الشكل اللي wa.me بيحتاجه: من غير +."""
    return str(canonical or '').lstrip('+')


def clean_phone(raw, allow_blank=False):
    """يتحقق ويرجّع الشكل القانوني، أو يرمي InvalidPhone برسالة عربية."""
    text = str(raw or '').strip()
    if not text:
        if allow_blank:
            return ''
        raise InvalidPhone(REQUIRED_MESSAGE)
    canonical = normalize_phone(text)
    if not canonical or not phone_kind(canonical):
        raise InvalidPhone(INVALID_MESSAGE)
    return canonical
