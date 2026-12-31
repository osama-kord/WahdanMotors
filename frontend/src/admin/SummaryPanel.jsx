import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { formatDate, formatClock } from '../utils/dates'
import { fmtMoney } from '../utils/money'
import { Bidi, Ltr } from '../utils/bidi'

// ملخص الورشة: أرقام الفترة مقارنة باللي قبلها، الوضع دلوقتي، وخط زمني باللي حصل (من سجل المراجعة).

const PERIODS = ['today', 'yesterday', 'week', 'month', 'last_month', 'custom']

const T = {
  ar: {
    subtitle: 'اللي حصل في الورشة في الفترة اللي تختارها، مقارنة باللي قبلها.',
    periods: { today: 'النهارده', yesterday: 'امبارح', week: 'الأسبوع ده', month: 'الشهر ده', last_month: 'الشهر اللي فات', custom: 'فترة معينة' },
    vs: { today: 'عن امبارح', yesterday: 'عن أول امبارح', week: 'عن نفس الأيام الأسبوع اللي فات', month: 'عن نفس الأيام الشهر اللي فات', last_month: 'عن الشهر اللي قبله', custom: 'عن الفترة اللي قبلها' },
    same: 'زي',
    from: 'من', to: 'لحد', show: 'اعرض',
    customHint: 'اختار تاريخ البداية والنهاية',
    kpi: {
      bookings: 'حجوزات جديدة', cars_in: 'عربيات دخلت', cars_done: 'عربيات خلصت', new_customers: 'عملاء جداد',
      collected: 'فلوس دخلت', work_value: 'قيمة الشغل اللي خلص', direct_sales: 'بيع مباشر', invoices: 'فواتير اتعملت',
    },
    cancelledOf: (n) => `منهم ${n} اتلغى`,
    now: 'دلوقتي',
    nowItems: {
      in_workshop: (n) => `${n} عربية في الورشة`,
      pending_bookings: (n) => `${n} حجز مستني تأكيد`,
      owed: (v, n) => `${v} جنيه على الناس (${n} فاتورة)`,
      low_stock: (n) => `${n} قطعة قربت تخلص`,
    },
    lists: { services: 'أكتر الخدمات المطلوبة', parts: 'قطع الغيار اللي اتصرفت', sources: 'الحجوزات جت منين' },
    piece: 'قطعة', booking: 'حجز',
    timeline: 'اللي حصل',
    fromSite: 'من الموقع',
    noEvents: 'مفيش حاجة اتسجلت في الفترة دي.',
    shownOf: (a, b) => `ظاهر أحدث ${a} من ${b}.`,
    fullLog: 'السجل الكامل للفترة دي',
    loading: 'بنجهّز الملخص...',
    error: 'مش قادرين نجيب الملخص',
    retry: 'جرّب تاني',
    egp: 'جنيه',
  },
  en: {
    subtitle: 'What happened in the workshop in the period you pick, compared with the one before.',
    periods: { today: 'Today', yesterday: 'Yesterday', week: 'This week', month: 'This month', last_month: 'Last month', custom: 'Custom' },
    vs: { today: 'vs yesterday', yesterday: 'vs the day before', week: 'vs same days last week', month: 'vs same days last month', last_month: 'vs the month before', custom: 'vs the period before' },
    same: 'Same',
    from: 'From', to: 'To', show: 'Show',
    customHint: 'Pick a start and end date',
    kpi: {
      bookings: 'New bookings', cars_in: 'Cars in', cars_done: 'Cars finished', new_customers: 'New customers',
      collected: 'Money in', work_value: 'Finished work value', direct_sales: 'Direct sales', invoices: 'Invoices made',
    },
    cancelledOf: (n) => `${n} cancelled`,
    now: 'Right now',
    nowItems: {
      in_workshop: (n) => `${n} car(s) in the workshop`,
      pending_bookings: (n) => `${n} booking(s) to confirm`,
      owed: (v, n) => `${v} EGP owed (${n} invoice(s))`,
      low_stock: (n) => `${n} part(s) running low`,
    },
    lists: { services: 'Most requested services', parts: 'Parts used', sources: 'Where bookings came from' },
    piece: 'pcs', booking: 'bookings',
    timeline: 'What happened',
    fromSite: 'From the website',
    noEvents: 'Nothing was recorded in this period.',
    shownOf: (a, b) => `Showing the latest ${a} of ${b}.`,
    fullLog: 'Full log for this period',
    loading: 'Preparing the summary...',
    error: 'Could not load the summary',
    retry: 'Try again',
    egp: 'EGP',
  },
}

const STATUS_AR = {
  draft: 'مسودة', sent: 'مرسلة', paid: 'مدفوعة', void: 'ملغية', open: 'مفتوح', in_progress: 'جاري الشغل',
  waiting_parts: 'مستني قطع', done: 'خلص', delivered: 'اتسلّمت', cancelled: 'ملغي', pending: 'جديد', confirmed: 'مؤكد',
  completed: 'اتنفّذ', converted: 'اتحوّل لأمر شغل',
}
const SOURCE_AR = { direct: 'مباشر', facebook: 'فيسبوك', instagram: 'إنستجرام', whatsapp: 'واتساب', google: 'جوجل' }
const MONEY_KPIS = ['collected', 'work_value', 'direct_sales']

// لون النقطة في الخط الزمني حسب نوع اللي حصل
function dotClass(action) {
  if (action === 'delete') return 'bg-red-500'
  if (action.startsWith('booking')) return 'bg-plate-500'
  if (action.startsWith('work_order') || action === 'stock_change') return 'bg-amber-500'
  if (action.startsWith('invoice') || action.startsWith('payment')) return 'bg-emerald-500'
  if (['login', 'settings_update', 'addon_toggle', 'account_update', 'system_migrate', 'backup_download'].includes(action) || action.startsWith('recovery')) return 'bg-slate-400'
  return 'bg-violet-500'
}

const localDay = (iso) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const localClock = (iso) => {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// أسماء ملفات تحديث قاعدة البيانات تقنية وطويلة: نعرض عددها بس، والأسماء نفسها في السجل الكامل.
function rowLabel(r, isAr) {
  if (r.action !== 'system_migrate') return r.label
  const n = String(r.label || '').split(',').filter((x) => x.trim()).length
  return isAr ? `${n} تحديث` : `${n} update${n === 1 ? '' : 's'}`
}

export default function SummaryPanel({ onNavigate, onOpenAudit }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [period, setPeriod] = useState('today')
  const [custom, setCustom] = useState({ from: '', to: '' })
  const [applied, setApplied] = useState({ from: '', to: '' })
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')

  const load = useCallback((quiet = false) => {
    if (period === 'custom' && (!applied.from || !applied.to)) {
      setState('idle')
      return
    }
    if (!quiet) setState('loading')
    const params = period === 'custom' ? { period, ...applied } : { period }
    api
      .get('/admin/workshop/summary/', { params })
      .then((res) => {
        setData(res.data)
        setState('ready')
      })
      .catch(() => { if (!quiet) setState('error') })
  }, [period, applied])

  useEffect(() => { load() }, [load])

  // النهارده بيتحدّث لوحده كل دقيقة طول ما الصفحة ظاهرة
  useEffect(() => {
    if (period !== 'today') return undefined
    const t = setInterval(() => document.visibilityState === 'visible' && load(true), 60000)
    return () => clearInterval(t)
  }, [period, load])

  const rangeText = (from, to) =>
    from === to ? formatDate(from, isAr, true) : `${formatDate(from, isAr)} – ${formatDate(to, isAr)}`

  const delta = (key) => {
    const cur = Number(data.current[key])
    const prev = Number(data.before[key])
    const diff = cur - prev
    const vs = L.vs[data.period]
    if (diff === 0) return { text: `${L.same} ${vs.replace(/^(عن|vs) /, '')}`, cls: 'text-slate-500 dark:text-slate-400' }
    const amount = MONEY_KPIS.includes(key) ? fmtMoney(Math.abs(diff)) : Math.abs(diff)
    return diff > 0
      ? { text: `▲ ${amount} ${vs}`, cls: 'text-emerald-700 dark:text-emerald-400' }
      : { text: `▼ ${amount} ${vs}`, cls: 'text-amber-700 dark:text-amber-400' }
  }

  const detail = (r) => {
    const a = r.after || {}
    if (['work_order_status', 'booking_status', 'invoice_status'].includes(r.action) && a.status) {
      return `← ${isAr ? STATUS_AR[a.status] || a.status : a.status}`
    }
    if (r.action === 'payment_create' && a.payment) {
      const how = { cash: isAr ? 'كاش' : 'cash', card: isAr ? 'كارت' : 'card', transfer: isAr ? 'تحويل' : 'transfer', wallet: isAr ? 'محفظة' : 'wallet' }[a.method] || a.method || ''
      return `${fmtMoney(a.payment)} ${L.egp}${how ? ` · ${how}` : ''}`
    }
    if (r.action === 'booking_create') {
      return [a.service, a.date && `${formatDate(a.date, isAr)} ${a.time || ''}`.trim(), a.photos ? `📷 ${a.photos}` : ''].filter(Boolean).join(' · ')
    }
    if (r.action === 'work_order_item' && a.unit_price) return `${Number(a.quantity)} × ${fmtMoney(a.unit_price)}`
    if (r.action === 'invoice_create' && a.total) return `${fmtMoney(a.total)} ${L.egp}`
    return ''
  }

  const chip = (active) =>
    `min-h-10 shrink-0 rounded-full px-4 text-sm font-bold transition-colors ${
      active ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700'
    }`
  const card = 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'
  const dateInput = 'min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900'

  // الخط الزمني متقسّم بالأيام
  const days = []
  for (const r of data?.timeline || []) {
    const d = localDay(r.at)
    if (!days.length || days[days.length - 1].day !== d) days.push({ day: d, rows: [] })
    days[days.length - 1].rows.push(r)
  }

  return (
    <div>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>

      <div className="mt-4 flex flex-wrap gap-2" role="tablist">
        {PERIODS.map((p) => (
          <button key={p} type="button" role="tab" aria-selected={period === p} onClick={() => setPeriod(p)} className={chip(period === p)}>
            {L.periods[p]}
          </button>
        ))}
      </div>

      {period === 'custom' && (
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => { e.preventDefault(); setApplied({ ...custom }) }}
        >
          <label className="grid gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
            {L.from}
            <input type="date" className={dateInput} value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
          </label>
          <label className="grid gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
            {L.to}
            <input type="date" className={dateInput} value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
          </label>
          <button type="submit" disabled={!custom.from || !custom.to} className="min-h-10 rounded-lg bg-plate-700 px-5 text-sm font-bold text-white disabled:opacity-50 dark:bg-band dark:text-slate-950">{L.show}</button>
        </form>
      )}

      {state === 'idle' && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.customHint}</p>}
      {state === 'loading' && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400" role="status">{L.loading}</p>}
      {state === 'error' && (
        <p className="mt-6 text-sm text-red-700 dark:text-red-400">
          {L.error} · <button type="button" onClick={() => load()} className="font-bold underline">{L.retry}</button>
        </p>
      )}

      {state === 'ready' && data && (
        <>
          <p className="mt-4 text-sm font-bold text-slate-800 dark:text-slate-200">{rangeText(data.from, data.to)}</p>

          <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {['bookings', 'cars_in', 'cars_done', 'new_customers', 'collected', 'work_value', 'direct_sales', 'invoices'].map((k) => {
              const d = delta(k)
              const isMoney = MONEY_KPIS.includes(k)
              return (
                <div key={k} className={`${card} ${isMoney ? 'col-span-2 sm:col-span-1' : ''}`}>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.kpi[k]}</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-slate-950 tabular-nums dark:text-white">
                    <Ltr>{isMoney ? fmtMoney(data.current[k]) : data.current[k]}</Ltr>
                    {isMoney && <span className="ms-1 text-sm font-bold text-slate-500 dark:text-slate-400">{L.egp}</span>}
                  </p>
                  <p className={`mt-1 text-xs font-semibold ${d.cls}`}>{d.text}</p>
                  {k === 'bookings' && data.current.bookings_cancelled > 0 && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{L.cancelledOf(data.current.bookings_cancelled)}</p>
                  )}
                </div>
              )
            })}
          </div>

          <h2 className="mt-6 text-sm font-extrabold text-slate-950 dark:text-white">{L.now}</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              ['in_workshop', 'workOrders', L.nowItems.in_workshop(data.now.in_workshop)],
              ['pending_bookings', 'bookings', L.nowItems.pending_bookings(data.now.pending_bookings), { bookingsFilter: 'pending' }],
              ['owed', 'invoices', L.nowItems.owed(fmtMoney(data.now.owed), data.now.unpaid_invoices)],
              ['low_stock', 'parts', L.nowItems.low_stock(data.now.low_stock)],
            ].map(([k, tab, text, opts]) => {
              const hot = k === 'owed' ? Number(data.now.owed) > 0 : Number(data.now[k]) > 0
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onNavigate?.(tab, opts)}
                  className={`min-h-10 rounded-lg px-3 text-start text-sm font-bold ${
                    hot ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {text}
                </button>
              )
            })}
          </div>

          <div className="mt-6 grid gap-3 md:grid-cols-3">
            {[
              ['services', (r) => `${r.count} ${L.booking}`],
              ['parts', (r) => `${r.quantity} ${L.piece}`],
              ['sources', (r) => `${r.count} ${L.booking}`],
            ].map(([key, fmt]) => (
              <div key={key} className={card}>
                <h3 className="text-sm font-extrabold text-slate-950 dark:text-white">{L.lists[key]}</h3>
                {data.lists[key].length === 0 ? (
                  <p className="mt-2 text-sm text-slate-400">—</p>
                ) : (
                  <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                    {data.lists[key].map((r) => (
                      <li key={r.name || r.source} className="flex items-center justify-between gap-3 py-1.5">
                        <span className="min-w-0 truncate">{key === 'sources' ? (isAr ? SOURCE_AR[r.source] || r.source : r.source) : r.name}</span>
                        <span className="shrink-0 font-bold tabular-nums text-slate-700 dark:text-slate-300">{fmt(r)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold text-slate-950 dark:text-white">{L.timeline}</h2>
            {onOpenAudit && data.timeline_total > 0 && (
              <button type="button" onClick={() => onOpenAudit({ from: data.from, to: data.to })} className="min-h-10 rounded-lg px-3 text-sm font-bold text-plate-700 hover:bg-plate-50 dark:text-band dark:hover:bg-white/5">
                {L.fullLog}
              </button>
            )}
          </div>
          {days.length === 0 && <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{L.noEvents}</p>}
          {data.timeline_total > data.timeline.length && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.shownOf(data.timeline.length, data.timeline_total)}</p>
          )}
          {days.map((g) => (
            <section key={g.day} className="mt-4">
              {data.from !== data.to && <h3 className="mb-2 text-xs font-extrabold text-slate-500 dark:text-slate-400">{formatDate(g.day, isAr, true)}</h3>}
              <ol className={`${card} divide-y divide-slate-100 p-0 dark:divide-slate-800`}>
                {g.rows.map((r) => {
                  const extra = detail(r)
                  return (
                    <li key={r.id} className="flex gap-3 px-4 py-2.5 text-sm">
                      <span className="w-16 shrink-0 pt-0.5 text-xs font-bold tabular-nums text-slate-500 dark:text-slate-400"><Ltr>{formatClock(localClock(r.at), isAr)}</Ltr></span>
                      <span aria-hidden="true" className={`mt-1.5 size-2.5 shrink-0 rounded-full ${dotClass(r.action)}`} />
                      <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                        <p className="text-slate-900 dark:text-slate-100">
                          <b>{r.action_label}</b>
                          {r.label && <span className="text-slate-700 dark:text-slate-300"> · <Bidi text={rowLabel(r, isAr)} /></span>}
                        </p>
                        {extra && <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400"><Bidi text={extra} /></p>}
                        <p className="mt-0.5 text-xs text-slate-400">{r.username || L.fromSite}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            </section>
          ))}
        </>
      )}
    </div>
  )
}
