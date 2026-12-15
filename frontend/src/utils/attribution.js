// مصدر الحملة: لينك الإعلان ممكن يفتح الرئيسية أو الخدمات مش صفحة الحجز، فبنحفظه أول ما يوصل
// ونبعته مع الحجز حتى لو العميل مشي بين الصفحات. آخر لينك حملة هو اللي بيكسب، وبيفضل ٣٠ يوم.
const KEY = 'wm_attribution'
const KEEP_MS = 30 * 24 * 60 * 60 * 1000

function fromParams(params) {
  const get = (k) => (params.get(k) || '').trim()
  let source = get('utm_source')
  // إعلانات من غير utm: معرّف النقرة بيقول المنصة
  if (!source) {
    if (get('fbclid')) source = 'facebook'
    else if (get('gclid') || get('gbraid') || get('wbraid')) source = 'google'
    else if (get('ttclid')) source = 'tiktok'
  }
  const utm_medium = get('utm_medium')
  const utm_campaign = get('utm_campaign')
  if (!source && !utm_campaign) return null
  return { source, utm_medium, utm_campaign }
}

export function captureAttribution(search) {
  try {
    const found = fromParams(new URLSearchParams(search || ''))
    if (found) localStorage.setItem(KEY, JSON.stringify({ ...found, ts: Date.now() }))
  } catch {
    /* التخزين مقفول: هنكمّل بالباراميترات الحالية بس */
  }
}

export function getAttribution(search) {
  const current = fromParams(new URLSearchParams(search || ''))
  if (current) return current
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (saved && Date.now() - saved.ts < KEEP_MS) {
      return { source: saved.source || '', utm_medium: saved.utm_medium || '', utm_campaign: saved.utm_campaign || '' }
    }
  } catch {
    /* تجاهل */
  }
  return { source: '', utm_medium: '', utm_campaign: '' }
}
