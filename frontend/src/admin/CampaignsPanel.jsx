import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { fmtMoney as money } from '../utils/money'

const T = {
  ar: {
    subtitle: 'كل إعلان جابلك كام حجز، كام منهم بقى أمر شغل، وكام جنيه اتفوتر منه.',
    period: 'الفترة',
    last: (n) => `آخر ${n} يوم`,
    all: 'كل الفترة',
    from: 'من',
    to: 'إلى',
    toMid: 'إلى',
    pick: 'اختار التاريخ',
    prev: 'الشهر اللي فات',
    next: 'الشهر الجاي',
    loading: 'بنحسب الأرقام...',
    error: 'حصلت مشكلة، جرّب تاني',
    retry: 'جرّب تاني',
    egp: 'جنيه',
    bestTitle: 'أحسن حملة',
    noBest: 'مفيش حجوزات جاية من حملات في الفترة دي.',
    cBookings: 'حجوزات',
    cOrders: 'أوامر شغل',
    cInvoiced: 'اتفوتر',
    cCollected: 'اتحصّل',
    cWaiting: 'لسه ما اتفوترش',
    cancelledN: (n) => `${n} ملغي`,
    estimate: 'قيمة تقديرية',
    campaign: 'الحملة',
    noCampaign: 'من غير حملة',
    noCampaignSub: 'دخلوا مباشر أو من غير لينك حملة',
    total: 'الإجمالي',
    totalSub: 'بيطابق قائمة الحجوزات',
    noName: 'من غير اسم حملة',
    unknownSource: 'مصدر مش معروف',
    empty: 'مفيش حجوزات في الفترة دي.',
    notes: [
      'الفترة بتتحسب بتاريخ الحجز. الفلوس بتتحسب من فواتير الحجوزات دي، حتى لو اتصدرت بعد الفترة.',
      '«اتفوتر» هو إجمالي الفواتير المرسلة والمدفوعة بعد الضريبة والخصم. الفاتورة المسودة والملغية مش بتتحسب فلوس.',
      '«لسه ما اتفوترش» هو الحجوزات غير الملغية اللي مالهاش فاتورة مرسلة أو مدفوعة، والرقم الصغير تحتها قيمة أمر الشغل المفتوح.',
    ],
  },
  en: {
    subtitle: 'For each ad: how many bookings it brought, how many became work orders, and how much was invoiced.',
    period: 'Period',
    last: (n) => `Last ${n} days`,
    all: 'All time',
    from: 'From',
    to: 'To',
    toMid: 'to',
    pick: 'Pick a date',
    prev: 'Previous month',
    next: 'Next month',
    loading: 'Calculating...',
    error: 'Something went wrong, try again',
    retry: 'Try again',
    egp: 'EGP',
    bestTitle: 'Best campaign',
    noBest: 'No bookings came from a campaign in this period.',
    cBookings: 'Bookings',
    cOrders: 'Work orders',
    cInvoiced: 'Invoiced',
    cCollected: 'Collected',
    cWaiting: 'Not invoiced yet',
    cancelledN: (n) => `${n} cancelled`,
    estimate: 'estimated value',
    campaign: 'Campaign',
    noCampaign: 'No campaign',
    noCampaignSub: 'Came directly or without a campaign link',
    total: 'Total',
    totalSub: 'Matches the bookings list',
    noName: 'No campaign name',
    unknownSource: 'Unknown source',
    empty: 'No bookings in this period.',
    notes: [
      'The period uses the booking date. Money comes from the invoices of those bookings, even if issued after the period.',
      '"Invoiced" is the total of sent and paid invoices after tax and discount. Draft and void invoices are not counted as money.',
      '"Not invoiced yet" is bookings that are not cancelled and have no sent or paid invoice. The small figure under it is the value of the open work order.',
    ],
  },
}

const SOURCE_AR = {
  facebook: 'فيسبوك',
  instagram: 'إنستجرام',
  whatsapp: 'واتساب',
  google: 'جوجل',
  tiktok: 'تيك توك',
}
const SOURCE_EN = { facebook: 'Facebook', instagram: 'Instagram', whatsapp: 'WhatsApp', google: 'Google', tiktok: 'TikTok' }

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const longDate = (s, isAr) =>
  parse(s).toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

const field =
  'inline-flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-start text-sm font-semibold text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

// رقم معزول: ما يتلخبطش مع النص العربي حواليه
const N = ({ children }) => (
  <bdi dir="ltr" className="whitespace-nowrap">
    {children}
  </bdi>
)

function sourceName(key, isAr, L) {
  if (!key) return L.unknownSource
  return (isAr ? SOURCE_AR : SOURCE_EN)[key] || key
}

function DateField({ label, value, onChange, min, max, isAr, L }) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => (value ? parse(value) : new Date()))
  const box = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const away = (e) => box.current && !box.current.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', away)
    document.addEventListener('touchstart', away)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', away)
      document.removeEventListener('touchstart', away)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const first = new Date(view.getFullYear(), view.getMonth(), 1)
  // الأسبوع بيبدأ السبت (زي مصر)
  const lead = (first.getDay() + 1) % 7
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const locale = isAr ? 'ar-EG-u-nu-latn' : 'en-GB'
  const weekdays = isAr
    ? ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة']
    : Array.from({ length: 7 }, (_, i) => new Date(2026, 11, 5 + i).toLocaleDateString(locale, { weekday: 'short' }))
  const monthLabel = first.toLocaleDateString(locale, { month: 'long', year: 'numeric' })
  const move = (n) => setView(new Date(view.getFullYear(), view.getMonth() + n, 1))
  const blocked = (s) => (min && s < min) || (max && s > max)
  const arrow = 'flex h-11 w-11 items-center justify-center rounded-full text-lg font-extrabold hover:bg-slate-100 dark:hover:bg-slate-800'

  return (
    <div className="relative" ref={box}>
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</span>
      <button
        type="button"
        className={field}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          if (!open) setView(value ? parse(value) : new Date())
          setOpen(!open)
        }}
      >
        <span>{value ? <bdi>{longDate(value, isAr)}</bdi> : <span className="text-slate-500">{L.pick}</span>}</span>
        <span aria-hidden="true" className="text-slate-400">▾</span>
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="absolute start-0 top-full z-30 mt-2 w-[19rem] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="flex items-center justify-between">
            <button type="button" aria-label={L.prev} className={arrow} onClick={() => move(-1)}>
              {isAr ? '›' : '‹'}
            </button>
            <bdi className="text-sm font-extrabold">{monthLabel}</bdi>
            <button type="button" aria-label={L.next} className={arrow} onClick={() => move(1)}>
              {isAr ? '‹' : '›'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-7 text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">
            {weekdays.map((w) => (
              <span key={w} className="truncate py-1 text-[10px]">{w}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-y-1 text-center">
            {cells.map((d, i) => {
              if (!d) return <span key={`e${i}`} />
              const s = iso(new Date(view.getFullYear(), view.getMonth(), d))
              const on = s === value
              return (
                <button
                  type="button"
                  key={s}
                  disabled={blocked(s)}
                  onClick={() => {
                    onChange(s)
                    setOpen(false)
                  }}
                  className={`mx-auto flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-30 ${
                    on ? 'bg-plate-700 text-white' : 'hover:bg-signal-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <bdi dir="ltr">{d}</bdi>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function Stat({ label, children, sub, tone = '' }) {
  return (
    <div className={`rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 ${tone}`}>
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-extrabold">{children}</div>
      {sub && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  )
}

function BestLine({ best, isAr, L }) {
  if (!best) return <p className="text-lg font-bold">{L.noBest}</p>
  const src = sourceName(best.source, isAr, L)
  const name = best.campaign ? <bdi dir={isAr ? 'rtl' : 'ltr'}>{isAr ? '«' : '“'}<bdi dir="ltr" className="font-extrabold">{best.campaign}</bdi>{isAr ? '»' : '”'}</bdi> : null
  const bookings = <N>{best.bookings}</N>
  const orders = <N>{best.work_orders}</N>
  const sum = <N>{money(best.invoiced)}</N>
  if (isAr) {
    return (
      <p className="text-lg font-bold leading-relaxed">
        أحسن حملة عندنا في الفترة دي {name ? <>{name} على {src}</> : <>{src} (من غير اسم حملة)</>}: جابت {best.bookings === 1 ? <>حجز واحد</> : <>{bookings} حجوزات</>}،{' '}
        {best.work_orders === 1 ? <>{orders} منهم بقى أمر شغل</> : best.work_orders === 2 ? <>{orders} منهم بقوا أمرين شغل</> : best.work_orders > 2 ? <>{orders} منهم بقوا أوامر شغل</> : <>ولسه ولا واحد منهم بقى أمر شغل</>}
        {best.basis === 'money' ? <>، واتفوتر منها {sum} جنيه.</> : <>، ولسه ما اتفوترش منها حاجة.</>}
      </p>
    )
  }
  return (
    <p className="text-lg font-bold leading-relaxed">
      Our best campaign in this period is {name ? <>{name} on {src}</> : <>{src} (no campaign name)</>}: it brought {bookings}{' '}
      {best.bookings === 1 ? 'booking' : 'bookings'},{' '}
      {best.work_orders > 1 ? <>{orders} became work orders</> : best.work_orders === 1 ? <>{orders} became a work order</> : <>none has become a work order yet</>}
      {best.basis === 'money' ? <>, and {sum} EGP has been invoiced.</> : <>, and nothing has been invoiced yet.</>}
    </p>
  )
}

function Figures({ r, L, compact }) {
  // نفس الأرقام للجدول وللكروت: الفلوس بالأخضر، واللي لسه ما اتفوترش لوحده بخط منقّط
  const Tag = compact ? 'div' : 'td'
  const cls = compact ? '' : 'px-3 py-3 align-top'
  const cap = (text) => compact && <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{text}</div>
  return (
    <>
      <Tag className={cls}>
        {cap(L.cBookings)}
        <div className="font-extrabold"><N>{r.bookings}</N></div>
        {r.cancelled > 0 && <div className="text-[11px] text-slate-500 dark:text-slate-400">{L.cancelledN(r.cancelled)}</div>}
      </Tag>
      <Tag className={cls}>
        {cap(L.cOrders)}
        <div className="font-extrabold"><N>{r.work_orders}</N></div>
      </Tag>
      <Tag className={cls}>
        {cap(L.cInvoiced)}
        <div className={`font-extrabold ${Number(r.invoiced) > 0 ? 'text-green-700 dark:text-green-400' : 'text-slate-400 dark:text-slate-500'}`}><N>{money(r.invoiced)}</N> <span className="text-xs font-semibold">{L.egp}</span></div>
      </Tag>
      <Tag className={cls}>
        {cap(L.cCollected)}
        <div className="font-bold"><N>{money(r.collected)}</N> <span className="text-xs font-semibold">{L.egp}</span></div>
      </Tag>
      <Tag className={cls}>
        <div className="inline-block rounded-lg border border-dashed border-slate-300 px-2 py-1 dark:border-slate-600">
          {cap(L.cWaiting)}
          <div className="font-bold"><N>{r.waiting}</N></div>
          {Number(r.waiting_value) > 0 && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400"><N>{money(r.waiting_value)}</N> {L.egp} · {L.estimate}</div>
          )}
        </div>
      </Tag>
    </>
  )
}

export default function CampaignsPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const today = useMemo(() => iso(new Date()), [])
  const daysAgo = (n) => {
    const d = new Date()
    d.setDate(d.getDate() - (n - 1))
    return iso(d)
  }
  const [preset, setPreset] = useState(30)
  const [range, setRange] = useState({ from: daysAgo(30), to: today })
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    setState('loading')
    const params = {}
    if (range.from) params.from = range.from
    if (range.to) params.to = range.to
    api
      .get('/admin/campaigns/', { params })
      .then((res) => {
        if (!alive) return
        setData(res.data)
        setState('ready')
      })
      .catch(() => alive && setState('error'))
    return () => {
      alive = false
    }
  }, [range, tick])

  const choose = (p) => {
    setPreset(p)
    setRange(p === 'all' ? { from: '', to: '' } : { from: daysAgo(p), to: today })
  }
  const custom = (patch) => {
    setPreset('custom')
    setRange((r) => ({ ...r, ...patch }))
  }

  const chip = (active) =>
    `min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
      active ? 'bg-plate-700 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
    }`

  const rangeText = range.from && range.to ? (
    <>
      {L.from} <bdi>{longDate(range.from, isAr)}</bdi> {L.toMid} <bdi>{longDate(range.to, isAr)}</bdi>
    </>
  ) : range.from ? (
    <>
      {L.from} <bdi>{longDate(range.from, isAr)}</bdi>
    </>
  ) : range.to ? (
    <>
      {L.to} <bdi>{longDate(range.to, isAr)}</bdi>
    </>
  ) : (
    L.all
  )

  const rowName = (r) => (
    <div className="min-w-0">
      <div className="font-extrabold">
        {r.campaign ? <bdi dir="ltr">{r.campaign}</bdi> : <span className="text-slate-500 dark:text-slate-400">{L.noName}</span>}
      </div>
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{sourceName(r.source, isAr, L)}</div>
    </div>
  )

  return (
    <div>
      <p className="mt-4 text-slate-600 dark:text-slate-300">{L.subtitle}</p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{L.period}</span>
        {[7, 30, 90].map((n) => (
          <button key={n} type="button" onClick={() => choose(n)} className={chip(preset === n)}>
            {L.last(n)}
          </button>
        ))}
        <button type="button" onClick={() => choose('all')} className={chip(preset === 'all')}>
          {L.all}
        </button>
      </div>
      <div className="mt-3 grid max-w-xl gap-3 sm:grid-cols-2">
        <DateField label={L.from} value={range.from} max={range.to || today} onChange={(v) => custom({ from: v })} isAr={isAr} L={L} />
        <DateField label={L.to} value={range.to} min={range.from} max={today} onChange={(v) => custom({ to: v })} isAr={isAr} L={L} />
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{rangeText}</p>

      {state === 'error' && (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <p className="text-red-700 dark:text-red-400">{L.error}</p>
          <button type="button" onClick={() => setTick(tick + 1)} className={chip(false)}>{L.retry}</button>
        </div>
      )}
      {state === 'loading' && !data && <p className="mt-8 text-slate-500 dark:text-slate-400">{L.loading}</p>}

      {data && (
        <div className={`mt-6 grid gap-4 ${state === 'loading' ? 'opacity-60' : ''}`}>
          <div className="rounded-xl border border-signal-300 bg-signal-50 p-4 dark:border-signal-800 dark:bg-signal-950/40">
            <div className="text-xs font-bold text-plate-700 dark:text-signal-400">{L.bestTitle}</div>
            <div className="mt-1"><BestLine best={data.best} isAr={isAr} L={L} /></div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label={L.cBookings} sub={data.total.cancelled > 0 ? L.cancelledN(data.total.cancelled) : null}><N>{data.total.bookings}</N></Stat>
            <Stat label={L.cOrders}><N>{data.total.work_orders}</N></Stat>
            <Stat label={L.cInvoiced} tone="border-green-300 dark:border-green-900">
              <N>{money(data.total.invoiced)}</N> <span className="text-sm font-semibold">{L.egp}</span>
            </Stat>
            <Stat label={L.cWaiting} tone="border-dashed" sub={Number(data.total.waiting_value) > 0 ? <><N>{money(data.total.waiting_value)}</N> {L.egp} · {L.estimate}</> : null}>
              <N>{data.total.waiting}</N>
            </Stat>
          </div>

          {data.total.bookings === 0 ? (
            <p className="text-slate-500 dark:text-slate-400">{L.empty}</p>
          ) : (
            <>
              {/* موبايل: كارت لكل حملة */}
              <div className="grid gap-3 md:hidden">
                {[...data.rows.map((r) => ({ ...r, kind: 'row' })),
                  { ...data.no_campaign, kind: 'none' },
                  { ...data.total, kind: 'total' }].filter((r) => r.kind !== 'none' || r.bookings > 0).map((r, i) => (
                  <div
                    key={`${r.kind}${i}`}
                    className={`rounded-xl border p-4 ${
                      r.kind === 'total'
                        ? 'border-slate-400 bg-slate-100 dark:border-slate-600 dark:bg-slate-900'
                        : r.kind === 'none'
                          ? 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900'
                          : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950'
                    }`}
                  >
                    {r.kind === 'row' && rowName(r)}
                    {r.kind === 'none' && (
                      <div>
                        <div className="font-extrabold">{L.noCampaign}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{L.noCampaignSub}</div>
                      </div>
                    )}
                    {r.kind === 'total' && (
                      <div>
                        <div className="font-extrabold">{L.total}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{L.totalSub}</div>
                      </div>
                    )}
                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <Figures r={r} L={L} compact />
                    </div>
                  </div>
                ))}
              </div>

              {/* شاشة كبيرة: جدول */}
              <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block dark:border-slate-800 dark:bg-slate-950">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400">
                    <tr className="text-start">
                      {[L.campaign, L.cBookings, L.cOrders, L.cInvoiced, L.cCollected, L.cWaiting].map((h) => (
                        <th key={h} className="px-3 py-3 text-start font-semibold">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.rows.map((r) => (
                      <tr key={`${r.source}|${r.campaign}`}>
                        <td className="px-3 py-3">{rowName(r)}</td>
                        <Figures r={r} L={L} />
                      </tr>
                    ))}
                    {data.no_campaign.bookings > 0 && (
                      <tr className="bg-slate-50 dark:bg-slate-900">
                        <td className="px-3 py-3">
                          <div className="font-extrabold">{L.noCampaign}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">{L.noCampaignSub}</div>
                        </td>
                        <Figures r={data.no_campaign} L={L} />
                      </tr>
                    )}
                    <tr className="bg-slate-100 dark:bg-slate-800/60">
                      <td className="px-3 py-3">
                        <div className="font-extrabold">{L.total}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{L.totalSub}</div>
                      </td>
                      <Figures r={data.total} L={L} />
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {data.walk_in.work_orders > 0 && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {isAr ? (
                <>
                  {data.walk_in.work_orders === 1 ? 'فيه أمر شغل واحد' : data.walk_in.work_orders === 2 ? 'فيه أمرين شغل' : <>فيه <N>{data.walk_in.work_orders}</N> {data.walk_in.work_orders <= 10 ? 'أوامر شغل' : 'أمر شغل'}</>}{' '}
                  من غير حجز (عملاء جُم بنفسهم) في نفس الفترة، واتفوتر منها <N>{money(data.walk_in.invoiced)}</N> جنيه. مش داخلين في الحملات.
                </>
              ) : (
                <>
                  <N>{data.walk_in.work_orders}</N> {data.walk_in.work_orders === 1 ? 'work order came' : 'work orders came'} without a booking (walk-ins) in the same period, with <N>{money(data.walk_in.invoiced)}</N> EGP invoiced. {data.walk_in.work_orders === 1 ? 'It is' : 'They are'} not part of the campaigns.
                </>
              )}
            </p>
          )}
          <ul className="grid gap-1 text-xs text-slate-500 dark:text-slate-400">
            {L.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
