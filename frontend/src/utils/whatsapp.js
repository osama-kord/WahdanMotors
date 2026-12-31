// نفس قاعدة الباك اند بالظبط (backend/common/phones.py):
// كل رقم بنخزنه مصري وبشكل واحد: +20XXXXXXXXXX
//   موبايل: +20 + 10 أرقام تبدأ بـ 10 / 11 / 12 / 15
//   أرضي:   +20 + 9 أرقام تبدأ بـ 2..9
export const EG_COUNTRY_CODE = '20'
export const MOBILE_PREFIXES = ['10', '11', '12', '15']
const LANDLINE_FIRST_DIGITS = '23456789'

export function phoneKind(canonical) {
  if (!canonical || !String(canonical).startsWith('+')) return ''
  const national = String(canonical).slice(3)
  if (national.length === 10 && MOBILE_PREFIXES.includes(national.slice(0, 2))) return 'mobile'
  if (national.length === 9 && LANDLINE_FIRST_DIGITS.includes(national[0])) return 'landline'
  return ''
}

// ٠١٠ و ۰۱۰ ← 010
const latinDigits = (text) => text.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) % 16))

// بيقبل 01012345678 / 1012345678 / +201012345678 / 00201012345678 / بمسافات أو شرطات
// ويرجّع +20XXXXXXXXXX، أو '' لو الرقم مش رقم مصري صحيح.
export function normalizePhone(phone) {
  const raw = latinDigits(String(phone ?? '')).replace(/\D/g, '')
  if (!raw) return ''
  const digits = raw.startsWith('00') ? raw.slice(2) : raw
  let candidate
  if (digits.startsWith(EG_COUNTRY_CODE) && (digits.length === 11 || digits.length === 12)) {
    candidate = digits
  } else {
    const local = digits.startsWith('0') ? digits.slice(1) : digits
    candidate = EG_COUNTRY_CODE + local
  }
  if (candidate.length !== 11 && candidate.length !== 12) return ''
  const canonical = `+${candidate}`
  return phoneKind(canonical) ? canonical : ''
}

// الرسالة اللي بتتفتح مكتوبة جاهزة في واتساب من الصفحة العامة
export const DEFAULT_WA_MESSAGE = 'أهلاً، عايز أحجز موعد صيانة'

export function isMobilePhone(phone) {
  return phoneKind(normalizePhone(phone)) === 'mobile'
}

export function waLink(phone, text) {
  const digits = normalizePhone(phone).replace('+', '')
  if (!digits) return ''
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}
