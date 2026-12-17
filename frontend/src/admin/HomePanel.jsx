import { useTranslation } from 'react-i18next'
import { formatClock } from '../utils/dates'
import { Ltr } from '../utils/bidi'

// الصفحة الرئيسية للوحة: ملخص النهارده، وللمدير قائمة "كمّل بيانات موقعك".
// البيانات جاية من AdminDashboard (نفس الطلب اللي بيحدّث رقم الحجوزات الجديدة).

const badgeClass = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  confirmed: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
  completed: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  converted: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
}

const T = {
  ar: {
    loading: 'جاري التحميل...',
    error: 'مش قادرين نحمّل الملخص.',
    retry: 'جرّب تاني',
    pending: 'حجوزات جديدة',
    pendingSub: 'مستنية تأكيد منك',
    pendingNone: 'مفيش حاجة مستنياك',
    today: 'حجوزات النهارده',
    tomorrow: (n) => (n === 0 ? 'مفيش حجوزات بكرة' : `بكرة: ${n}`),
    open: 'عربيات في الورشة',
    openSub: 'أوامر شغل لسه ماتسلّمتش',
    todayTitle: 'مواعيد النهارده',
    todayEmpty: 'مفيش حجوزات النهارده.',
    allBookings: 'كل الحجوزات',
    converted: 'اتحوّل لأمر شغل',
    setupTitle: 'كمّل بيانات موقعك',
    setupNote: (done, total) => `خلصت ${done} من ${total}. الحاجات دي بتخلّي الموقع يبان كامل للعملاء.`,
    setupDone: 'بيانات الموقع كاملة ✓',
    fix: 'كمّل',
    edit: 'عدّل',
    items: {
      recovery: ['غيّر كلمة السر واحفظ كود الاستعادة', 'الكود ده اللي هيرجعلك كلمة السر لو نسيتها.'],
      notify: ['شغّل إشعارات الحجوزات على موبايلك', 'عشان تعرف بالحجز الجديد أول ما يتعمل، حتى لو اللوحة مقفولة.'],
      whatsapp: ['اكتب رقم الموبايل اللي عليه واتساب', 'من غيره زرار الواتساب في الموقع مش هيوصلك.'],
      prices: ['راجع الخدمات وأسعارها', 'الأسعار اللي موجودة مبدئية، عدّلها للحقيقية.'],
      gallery: ['ارفع صور من المركز', (c, t) => `فيه ${c} صورة، والأحسن ${t} على الأقل.`],
      spotlight: ['حط صورة لقسم الفحص', 'صورة جهاز الفحص أو الفنيين وهم شغالين.'],
    },
  },
  en: {
    loading: 'Loading...',
    error: 'Could not load the summary.',
    retry: 'Try again',
    pending: 'New bookings',
    pendingSub: 'Waiting for you to confirm',
    pendingNone: 'Nothing waiting',
    today: "Today's bookings",
    tomorrow: (n) => (n === 0 ? 'None tomorrow' : `Tomorrow: ${n}`),
    open: 'Cars in the workshop',
    openSub: 'Work orders not delivered yet',
    todayTitle: "Today's appointments",
    todayEmpty: 'No bookings today.',
    allBookings: 'All bookings',
    converted: 'Converted to work order',
    setupTitle: 'Finish your website',
    setupNote: (done, total) => `${done} of ${total} done. These make the site look complete to customers.`,
    setupDone: 'Website details complete ✓',
    fix: 'Do it',
    edit: 'Edit',
    items: {
      recovery: ['Change the password and save the recovery code', 'This code gets you back in if you forget the password.'],
      notify: ['Turn on booking alerts on your phone', 'Hear about new bookings right away, even with the dashboard closed.'],
      whatsapp: ['Add the mobile number that has WhatsApp', 'Without it the WhatsApp button on the site reaches no one.'],
      prices: ['Review the services and prices', 'The current prices are placeholders.'],
      gallery: ['Upload photos of the workshop', (c, t) => `${c} photo(s) so far; aim for at least ${t}.`],
      spotlight: ['Add a photo for the inspection section', 'The diagnostic machine or technicians at work.'],
    },
  },
}

// كل بند بيودّي لأنهي تبويب
const TARGET = { recovery: 'account', notify: 'settings', whatsapp: 'location', prices: 'services', gallery: 'gallery', spotlight: 'content' }

function StatCard({ label, value, sub, onClick, tone = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border border-slate-200 bg-white p-4 text-start transition hover:border-plate-400 hover:shadow-sm dark:border-slate-800 dark:bg-slate-950 dark:hover:border-slate-600 ${tone}`}
    >
      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-1 text-3xl font-extrabold"><bdi dir="ltr">{value}</bdi></div>
      {sub && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
    </button>
  )
}

export default function HomePanel({ data, state, onRetry, onNavigate }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']

  if (!data && state === 'error')
    return (
      <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
        <p>{L.error}</p>
        <button onClick={onRetry} className="mt-3 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white">{L.retry}</button>
      </div>
    )
  if (!data) return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.loading}</p>

  const setup = data.setup || []
  const doneCount = setup.filter((s) => s.done).length
  const statusLabel = (st) => (st === 'converted' ? L.converted : t(`admin.${st}`))

  return (
    <div className="mt-6 grid gap-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard
          label={L.pending}
          value={data.pending_bookings}
          sub={data.pending_bookings > 0 ? L.pendingSub : L.pendingNone}
          onClick={() => onNavigate('bookings', { bookingsFilter: 'pending' })}
          tone={data.pending_bookings > 0 ? 'border-yellow-300 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/40' : ''}
        />
        <StatCard
          label={L.today}
          value={data.today_bookings.length}
          sub={L.tomorrow(data.tomorrow_bookings)}
          onClick={() => onNavigate('bookings')}
        />
        <StatCard label={L.open} value={data.open_work_orders} sub={L.openSub} onClick={() => onNavigate('workOrders')} />
      </div>

      {setup.length > 0 && doneCount < setup.length && (
        <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
          <h2 className="font-extrabold">{L.setupTitle}</h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{L.setupNote(doneCount, setup.length)}</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-full rounded-full bg-green-500" style={{ width: `${(doneCount / setup.length) * 100}%` }} />
          </div>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {setup.map((s) => {
              const [title, hint] = L.items[s.key] || [s.key, '']
              return (
                <li key={s.key} className="flex items-center gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold ${
                      s.done ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'
                    }`}
                  >
                    {s.done ? '✓' : ''}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-bold ${s.done ? 'text-slate-400 line-through dark:text-slate-500' : ''}`}>{title}</div>
                    {!s.done && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {typeof hint === 'function' ? hint(s.count ?? 0, s.target ?? 0) : hint}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(TARGET[s.key])}
                    className={`min-h-9 shrink-0 rounded-lg px-3 text-sm font-semibold ${
                      s.done
                        ? 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        : 'bg-plate-700 text-white hover:bg-plate-800 dark:bg-band dark:text-slate-950'
                    }`}
                  >
                    {s.done ? L.edit : L.fix}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-extrabold">{L.todayTitle}</h2>
          <button type="button" onClick={() => onNavigate('bookings')} className="text-sm font-semibold text-plate-700 hover:underline dark:text-signal-400">
            {L.allBookings}
          </button>
        </div>
        {data.today_bookings.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{L.todayEmpty}</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {data.today_bookings.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <span className="w-20 shrink-0 text-sm font-extrabold">{formatClock(b.time, isAr)}</span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold">{b.customer_name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {isAr ? b.service_ar : b.service_en}
                    {b.vehicle ? ` · ${b.vehicle}` : ''}
                  </div>
                </div>
                <a href={`tel:${b.phone}`} className="text-sm font-semibold text-plate-700 hover:underline dark:text-signal-400">
                  <Ltr>{b.phone}</Ltr>
                </a>
                <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${badgeClass[b.status] || ''}`}>{statusLabel(b.status)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
