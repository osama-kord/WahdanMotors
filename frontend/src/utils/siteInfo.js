import api from '../api/client'

// مصدر واحد لبيانات الموقع العامة: العنوان والتليفون والخريطة ومواعيد العمل
// بتيجي من سجل "الموقع" وإعدادات الورشة في القاعدة، مش من نص مكتوب في الكود.

let cache = null
let pending = null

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
  const digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('00')) return digits.slice(2)
  if (digits.startsWith('0')) return `20${digits.slice(1)}`
  return digits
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

const DAY_AR = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد']
const DAY_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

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
