import api from '../api/client'
import { normalizePhone } from './whatsapp'

// مصدر واحد لبيانات الموقع العامة: العنوان والتليفون والخريطة ومواعيد العمل
// بتيجي من سجل "الموقع" وإعدادات الورشة في القاعدة، مش من نص مكتوب في الكود.

// سنة افتتاح المركز. سنين الخبرة في الرئيسية بتتحسب منها، فبتزيد لوحدها كل سنة.
export const FOUNDED_YEAR = 1976

// شعار المركز، بالنص اللي صاحبه عاوزه
export const SLOGAN = { ar: 'مع وهدان انت في أمان', en: 'With Wahdan, you are in safe hands' }

let cache = null
let pending = null

// بعد ما صاحب الورشة يحفظ تعديل من اللوحة
export function clearSiteInfo() {
  cache = null
  pending = null
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('site-info-change'))
}

// نص عربي أو إنجليزي من حقلين base_ar / base_en، والإنجليزي الفاضي بيرجع للعربي
export function pick(obj, base, isAr) {
  if (!obj) return ''
  const ar = obj[`${base}_ar`] ?? ''
  const en = obj[`${base}_en`] ?? ''
  return isAr ? ar : en || ar
}

// عنصر قايمة شكله {ar, en}
export function pickItem(item, isAr) {
  return isAr ? item.ar : item.en || item.ar
}

export function loadSiteInfo(lang = 'ar') {
  if (cache && cache.lang === lang) return Promise.resolve(cache.data)
  if (pending && pending.lang === lang) return pending.promise
  const promise = api
    .get(`/site-info/?lang=${lang}`)
    .then((res) => {
      cache = { lang, data: res.data }
      pending = null
      return res.data
    })
    .catch((e) => {
      pending = null
      return null
    })
  pending = { lang, promise }
  return promise
}

export function waNumber(phone) {
  return normalizePhone(phone).replace('+', '')
}

export function formatTime(value, isAr) {
  if (!value) return ''
  const [hRaw, mRaw] = String(value).split(':')
  const h = Number(hRaw)
  if (Number.isNaN(h)) return value
  const m = Number(mRaw || 0)
  const suffix = isAr ? (h < 12 ? 'ص' : 'م') : (h < 12 ? 'AM' : 'PM')
  const hour12 = h % 12 === 0 ? 12 : h % 12
  const mins = m ? `:${String(m).padStart(2, '0')}` : ''
  return isAr ? `${hour12}${mins}${suffix}` : `${hour12}:${String(m).padStart(2, '0')} ${suffix}`
}

export const DAY_AR = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
export const DAY_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function formatDays(days, isAr) {
  const list = (days || []).map(Number).sort((a, b) => a - b)
  if (list.length === 0) return ''
  if (list.length === 7) return isAr ? 'كل يوم' : 'Every day'
  const satToThu = [0, 1, 2, 3, 5, 6]
  if (list.length === 6 && satToThu.every((d) => list.includes(d))) {
    return isAr ? 'السبت – الخميس' : 'Sat – Thu'
  }
  const names = isAr ? DAY_AR : DAY_EN
  return list.map((d) => names[d] ?? d).join(isAr ? '، ' : ', ')
}

export function hoursLabel(hours, isAr) {
  if (!hours || !hours.open_time || !hours.close_time) return ''
  const days = formatDays(hours.working_days, isAr)
  const span = `${formatTime(hours.open_time, isAr)} – ${formatTime(hours.close_time, isAr)}`
  return days ? `${days}: ${span}` : span
}

// مواعيد العمل لكل يوم → سطور مدمجة. العرض بيبدأ من السبت.
const WEEK_ORDER = [5, 6, 0, 1, 2, 3, 4]

export function openingHoursLines(list, isAr) {
  if (!Array.isArray(list) || list.length !== 7) return []
  const byDay = Object.fromEntries(list.map((h) => [h.day, h]))
  const names = isAr ? DAY_AR : DAY_EN
  const keyOf = (h) => (h.closed ? 'closed' : `${h.open}-${h.close}`)
  const groups = []
  WEEK_ORDER.forEach((d) => {
    const h = byDay[d]
    if (!h) return
    const last = groups[groups.length - 1]
    if (last && last.key === keyOf(h)) last.days.push(d)
    else groups.push({ key: keyOf(h), days: [d], h })
  })
  if (groups.length === 1 && !groups[0].h.closed) {
    return [`${isAr ? 'كل يوم' : 'Every day'}: ${formatTime(groups[0].h.open, isAr)} – ${formatTime(groups[0].h.close, isAr)}`]
  }
  return groups.map((g) => {
    const first = names[g.days[0]]
    const lastName = names[g.days[g.days.length - 1]]
    const label = g.days.length === 1 ? first : `${first} – ${lastName}`
    const value = g.h.closed
      ? (isAr ? 'إجازة' : 'Closed')
      : `${formatTime(g.h.open, isAr)} – ${formatTime(g.h.close, isAr)}`
    return `${label}: ${value}`
  })
}

// الساعة والتاريخ دلوقتي في مصر، مهما كانت ساعة جهاز العميل.
// day: 0 = الاثنين … 6 = الأحد (نفس ترقيم مواعيد العمل)
export function cairoNow(at = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at)
  const get = (type) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    day: DAY_EN.indexOf(get('weekday')),
    time: `${get('hour')}:${get('minute')}`,
    date: `${get('year')}-${get('month')}-${get('day')}`,
  }
}

// التاريخ ده بعد كام يوم من النهارده (yyyy-mm-dd)
export function daysBetween(from, to) {
  const ms = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)))
  return Math.round((ms(to) - ms(from)) / 86400000)
}

// مفتوحين دلوقتي؟ ولو لأ، بنفتح إمتى؟
// {open: true, close} أو {open: false, inDays: 0|1|…, day, at} أو null لو المواعيد مش معروفة
export function openStatus(hours, now = cairoNow()) {
  if (!Array.isArray(hours) || hours.length !== 7 || now.day < 0) return null
  const byDay = Object.fromEntries(hours.map((h) => [h.day, h]))
  const today = byDay[now.day]
  if (today && !today.closed && today.open <= now.time && now.time < today.close) {
    return { open: true, close: today.close }
  }
  if (today && !today.closed && now.time < today.open) {
    return { open: false, inDays: 0, day: now.day, at: today.open }
  }
  for (let i = 1; i <= 7; i++) {
    const d = (now.day + i) % 7
    const h = byDay[d]
    if (h && !h.closed) return { open: false, inDays: i, day: d, at: h.open }
  }
  return null
}
