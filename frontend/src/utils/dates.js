// تواريخ واضحة للمصريين: اليوم + اسم الشهر + السنة (مفيش 12/07 ولا 2026-12-07).
// أرقام لاتينية (1 2 3) عشان تطابق باقي الموقع.
const AR = 'ar-EG-u-nu-latn'
const EN = 'en-GB'

function parse(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value ?? ''))
  if (!m) return null
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
}

export function monthNames(isAr) {
  const f = new Intl.DateTimeFormat(isAr ? AR : EN, { month: 'long', timeZone: 'UTC' })
  return Array.from({ length: 12 }, (_, i) => f.format(new Date(Date.UTC(2026, i, 1))))
}

// "7 ديسمبر 2026" / "7 December 2026"، ومع withWeekday: "الاثنين 7 ديسمبر 2026"
export function formatDate(value, isAr, withWeekday = false) {
  const d = parse(value)
  if (!d) return value ? String(value) : ''
  const opts = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }
  if (withWeekday) opts.weekday = 'long'
  const s = new Intl.DateTimeFormat(isAr ? AR : EN, opts).format(d)
  return isAr ? s.replace(/،/g, '') : s
}

// "10:00" -> "10:00 ص" / "10:00 AM"
export function formatClock(value, isAr) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ''))
  if (!m) return value ? String(value) : ''
  const h = Number(m[1])
  const suffix = isAr ? (h < 12 ? 'ص' : 'م') : h < 12 ? 'AM' : 'PM'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${suffix}`
}

// تاريخ ووقت إيداع (ISO datetime) كتاريخ واضح بس
export function formatDateTimeISO(value, isAr) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  return new Intl.DateTimeFormat(isAr ? AR : EN, { day: 'numeric', month: 'long', year: 'numeric' }).format(d).replace(/،/g, '')
}
