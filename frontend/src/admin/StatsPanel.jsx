import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAddons } from './addons'
import api from '../api/client'
import { formatDayMonth } from '../utils/dates'

const T = {
  ar: {
    subtitle: 'أرقام الورشة من أوامر الشغل المقفولة (تم العمل أو التسليم) والدفعات الفعلية.',
    period: 'الفترة',
    days: (n) => `آخر ${n} يوم`,
    loading: 'بنحسب الأرقام...',
    error: 'حصلت مشكلة، جرّب تاني',
    revenue: 'الإيراد',
    profit: 'الربح',
    profitNote: 'الإيراد ناقص تكلفة قطع الغيار (أجور الفنيين مش متسجلة)',
    collected: 'اتحصّل فعليًا',
    closed: 'أوامر مقفولة',
    average: 'متوسط أمر الشغل',
    labor: 'أجرة',
    partsRev: 'قطع غيار',
    partsCost: 'تكلفة القطع',
    perDay: 'الإيراد يوم بيوم',
    noData: 'مفيش أوامر شغل مقفولة في الفترة دي',
    topServices: 'أكتر خدمة مطلوبة',
    topParts: 'أكتر قطعة اتباعت',
    orders: 'أمر',
    pieces: 'قطعة',
    technicians: 'أداء الفنيين',
    techNote: 'من حقل «الفني المسؤول» في أمر الشغل',
    avgDays: 'متوسط الأيام',
    lowStock: 'قطع على وشك تخلص',
    lowNone: 'كل القطع فوق حد إعادة الطلب',
    left: 'الرصيد',
    limit: 'الحد',
    repeat: 'عملاء بيرجعوا',
    repeatNone: 'مفيش عميل قفل عنده أمرين شغل لسه',
    repeatCount: (a, b) => `${a} من ${b} عميل رجعوا أكتر من مرة`,
    spent: 'صرف',
    open: 'الورشة دلوقتي',
    inShop: 'اللي في الورشة (لسه ما اتسلمتش)',
    unpaid: 'فواتير مش مدفوعة بالكامل',
    todayBookings: 'حجوزات النهارده',
    pendingBookings: 'حجوزات مستنية رد',
    unpaidTotal: 'المتبقي',
    egp: 'جنيه',
    noTech: 'من غير فني',
  },
  en: {
    subtitle: 'Workshop numbers from closed work orders (done or delivered) and real payments.',
    period: 'Period',
    days: (n) => `Last ${n} days`,
    loading: 'Calculating...',
    error: 'Something went wrong, try again',
    revenue: 'Revenue',
    profit: 'Profit',
    profitNote: 'Revenue minus parts cost (technician pay is not recorded)',
    collected: 'Actually collected',
    closed: 'Closed orders',
    average: 'Average order',
    labor: 'Labor',
    partsRev: 'Parts',
    partsCost: 'Parts cost',
    perDay: 'Revenue per day',
    noData: 'No closed work orders in this period',
    topServices: 'Most requested service',
    topParts: 'Most sold part',
    orders: 'orders',
    pieces: 'pcs',
    technicians: 'Technician performance',
    techNote: 'From the work order "technician" field',
    avgDays: 'Avg days',
    lowStock: 'Low stock',
    lowNone: 'Every part is above its reorder level',
    left: 'Stock',
    limit: 'Reorder at',
    repeat: 'Repeat customers',
    repeatNone: 'No customer has two closed orders yet',
    repeatCount: (a, b) => `${a} of ${b} customers came back more than once`,
    spent: 'Spent',
    open: 'Workshop right now',
    inShop: 'In the workshop (not yet delivered)',
    unpaid: 'Unpaid or part-paid invoices',
    todayBookings: 'Bookings today',
    pendingBookings: 'Bookings waiting for a reply',
    unpaidTotal: 'Outstanding',
    egp: 'EGP',
    noTech: 'No technician',
  },
}

const PERIODS = [7, 30, 90]
const money = (v) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })

function Card({ label, value, sub, tone = '' }) {
  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950 ${tone}`}>
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-2xl font-black"><bdi dir="ltr">{value}</bdi></div>
      {sub && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
    </div>
  )
}

function Box({ title, note, children }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
      <h3 className="font-black">{title}</h3>
      {note && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{note}</p>}
      <div className="mt-3 grid gap-2">{children}</div>
    </div>
  )
}

function Row({ left, right, sub }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <div className="min-w-0">
        <div className="font-bold">{left}</div>
        {sub && <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
      </div>
      <div className="shrink-0 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-200"><bdi dir="ltr">{right}</bdi></div>
    </div>
  )
}

export default function StatsPanel() {
  const { addons } = useAddons()
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [days, setDays] = useState(30)
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')

  useEffect(() => {
    setState('loading')
    api
      .get(`/admin/workshop/stats/?days=${days}`)
      .then((res) => {
        setData(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [days])

  const full = data && data.revenue !== undefined
  const maxDay = full ? Math.max(1, ...data.revenue_by_day.map((d) => Number(d.revenue))) : 1

  return (
    <div>
      <p className="mt-4 text-slate-600 dark:text-slate-300">{L.subtitle}</p>

      {full && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{L.period}</span>
          {PERIODS.map((n) => (
            <button
              key={n}
              onClick={() => setDays(n)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
                days === n
                  ? 'bg-orange-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
              }`}
            >
              {L.days(n)}
            </button>
          ))}
        </div>
      )}

      {state === 'loading' && !data && <p className="mt-8 text-slate-500 dark:text-slate-400">{L.loading}</p>}
      {state === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{L.error}</p>}

      {data && (
        <div className={`mt-6 grid gap-4 ${state === 'loading' ? 'opacity-60' : ''}`}>
          {full && (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card label={L.revenue} value={`${money(data.revenue)} ${L.egp}`}
                  sub={`${L.labor} ${money(data.labor_revenue)} · ${L.partsRev} ${money(data.parts_revenue)}`} />
                {addons.accounting && (
                  <Card label={L.profit} value={`${money(data.profit)} ${L.egp}`}
                    sub={`${L.partsCost} ${money(data.parts_cost)}`} tone="border-green-300 dark:border-green-900" />
                )}
                <Card label={L.collected} value={`${money(data.collected)} ${L.egp}`} />
                <Card label={L.closed} value={data.closed_orders}
                  sub={`${L.average} ${money(data.average_order)} ${L.egp}`} />
              </div>
              {addons.accounting && <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">{L.profitNote}</p>}

              <Box title={L.perDay}>
                {data.revenue_by_day.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noData}</p>}
                {data.revenue_by_day.map((d) => (
                  <div key={d.date} className="flex items-center gap-2 text-xs">
                    <span className="w-24 shrink-0 text-slate-500 dark:text-slate-400">{formatDayMonth(d.date, isAr)}</span>
                    <div className="h-3 flex-1 rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-3 rounded-full bg-amber-500" style={{ width: `${(Number(d.revenue) / maxDay) * 100}%` }} />
                    </div>
                    <span className="w-16 shrink-0 text-end font-bold">{money(d.revenue)}</span>
                  </div>
                ))}
              </Box>

              <div className="grid gap-4 lg:grid-cols-2">
                <Box title={L.topServices}>
                  {data.top_services.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noData}</p>}
                  {data.top_services.map((s) => (
                    <Row key={s.name} left={s.name} sub={`${s.orders} ${L.orders}`} right={`${money(s.revenue)} ${L.egp}`} />
                  ))}
                </Box>
                <Box title={L.topParts}>
                  {data.top_parts.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noData}</p>}
                  {data.top_parts.map((p) => (
                    <Row key={p.name} left={p.name} sub={`${p.quantity} ${L.pieces}`} right={`${money(p.revenue)} ${L.egp}`} />
                  ))}
                </Box>
                {addons.technicians && (
                  <Box title={L.technicians} note={L.techNote}>
                    {data.technicians.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noData}</p>}
                    {data.technicians.map((t) => (
                      <Row
                        key={t.name}
                        left={t.name === 'من غير فني' ? L.noTech : t.name}
                        sub={`${t.orders} ${L.orders} · ${L.avgDays} ${t.avg_days}`}
                        right={`${money(t.revenue)} ${L.egp}`}
                      />
                    ))}
                  </Box>
                )}
                <Box
                  title={L.repeat}
                  note={data.customers_with_closed_orders ? L.repeatCount(data.repeat_customer_count, data.customers_with_closed_orders) : null}
                >
                  {data.repeat_customers.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.repeatNone}</p>}
                  {data.repeat_customers.map((c) => (
                    <Row key={c.id} left={c.name} sub={`${c.orders} ${L.orders}`} right={`${L.spent} ${money(c.spent)} ${L.egp}`} />
                  ))}
                </Box>
              </div>
            </>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <Box title={L.lowStock}>
              {(data.low_stock || []).length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.lowNone}</p>}
              {(data.low_stock || []).map((p) => (
                <Row key={p.id} left={p.name} sub={`${L.limit} ${p.reorder_level}`}
                  right={<span className={p.stock_qty === 0 ? 'text-red-600' : 'text-orange-700 dark:text-amber-400'}>{L.left} {p.stock_qty}</span>} />
              ))}
            </Box>
            <Box title={L.open}>
              <Row left={L.inShop} right={data.open_work_orders} />
              <Row left={L.todayBookings} right={data.today_bookings} />
              <Row left={L.pendingBookings} right={data.pending_bookings} />
              <Row left={L.unpaid} sub={`${L.unpaidTotal} ${money(data.unpaid_total)} ${L.egp}`} right={data.unpaid_invoices} />
            </Box>
          </div>
        </div>
      )}
    </div>
  )
}
