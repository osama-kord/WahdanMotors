import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { isMobilePhone, waLink } from '../utils/whatsapp'
import { formatDate } from '../utils/dates'
import { Num } from '../utils/bidi'

export default function RemindersPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const X = isAr
    ? {
        every: (m, k) => <>كل <Num>{m}</Num> شهر · كل <Num>{Number(k).toLocaleString()}</Num> كم</>,
        dateOver: (d) => `فات الميعاد بـ ${Math.abs(d)} يوم`,
        today: 'الميعاد النهارده',
        inDays: (d) => `باقي ${d} يوم`,
        kmOver: (n) => `عدّت الفاصل بـ ${Math.abs(n).toLocaleString()} كم`,
        kmNow: 'وصلت للفاصل بالكيلومترات',
        noDate: 'مفيش موعد متسجل',
        reason: 'سبب الاستحقاق',
        odo: 'العداد',
        last: 'آخر صيانة عند',
      }
    : {
        every: (m, k) => <>every <Num>{m}</Num> months · every <Num>{Number(k).toLocaleString()}</Num> km</>,
        dateOver: (d) => `${Math.abs(d)} days overdue`,
        today: 'Due today',
        inDays: (d) => `${d} days left`,
        kmOver: (n) => `${Math.abs(n).toLocaleString()} km past the interval`,
        kmNow: 'Reached the mileage interval',
        noDate: 'No date set',
        reason: 'Due because',
        odo: 'Odometer',
        last: 'Last service at',
      }
  const reasonsOf = (c) => {
    const r = []
    if (c.days_left !== null && c.days_left !== undefined) {
      if (c.days_left < 0) r.push(X.dateOver(c.days_left))
      else if (c.days_left === 0) r.push(X.today)
      else r.push(X.inDays(c.days_left))
    }
    if (c.km_due) r.push(c.km_left < 0 ? X.kmOver(c.km_left) : X.kmNow)
    return r
  }
  const [items, setItems] = useState([])
  const [state, setState] = useState('loading')

  const load = useCallback(() => {
    api
      .get('/admin/reminders/?days=30')
      .then((res) => {
        setItems(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // التذكير بيروح للعميل. لو اسم العميل أو بيانات العربية عربي، الرسالة تطلع عربي
  // حتى لو الواجهة إنجليزي — عشان ما تبقاش نص إنجليزي ونص عربي.
  const arabicData = (c) => /[\u0600-\u06FF]/.test(`${c.name || ''} ${c.car || ''}`)
  const prettyDate = (iso) => {
    const [y, m, d] = iso.split('-')
    return y && m && d ? `${d}/${m}/${y}` : iso
  }
  const reminderMsg = (c) => {
    const lng = arabicData(c) || isAr ? 'ar' : 'en'
    const car = (c.car || '').trim()
    const opts = {
      lng,
      name: c.name,
      car: car ? t('reminders.msgCar', { car, lng }) : t('reminders.msgNoCar', { lng }),
    }
    return c.next_maintenance_date
      ? t('reminders.msgDate', { ...opts, date: prettyDate(c.next_maintenance_date) })
      : t('reminders.msgKm', opts)
  }

  return (
    <div>
      <p className="mt-4 text-slate-600 dark:text-slate-300">{t('reminders.subtitle')}</p>

      {state === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {state === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {state === 'ready' && items.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('reminders.empty')}</p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <div
            key={c.id}
            className={`rounded-2xl border p-5 ${
              c.overdue
                ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950'
                : 'border-yellow-300 bg-yellow-50 dark:border-yellow-900 dark:bg-yellow-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{c.name}</h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  c.overdue
                    ? 'bg-red-600 text-white'
                    : 'bg-yellow-500 text-white'
                }`}
              >
                {c.overdue ? t('reminders.overdue') : t('reminders.dueSoon')}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {c.car || t('reminders.noCar')}
            </p>
            <p className="mt-2 text-sm">
              {t('reminders.dueDate')}:{' '}
              {c.next_maintenance_date ? (
                <span className="font-bold">{formatDate(c.next_maintenance_date, isAr)}</span>
              ) : (
                <span className="font-bold">{X.noDate}</span>
              )}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
              {X.reason}: {reasonsOf(c).join(' + ')}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {X.every(c.interval_months, c.interval_km)}
              {c.mileage != null && (
                <>
                  {' · '}
                  {X.odo} <span dir="ltr">{Number(c.mileage).toLocaleString()}</span>
                  {c.last_service_mileage != null && (
                    <>
                      {' · '}
                      {X.last} <span dir="ltr">{Number(c.last_service_mileage).toLocaleString()}</span>
                    </>
                  )}
                </>
              )}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {isMobilePhone(c.phone) ? (
                <a
                  href={waLink(c.phone, reminderMsg(c))}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                >
                  {t('reminders.openWhatsApp')}
                </a>
              ) : (
                <span className="rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  {t('customers.noWhatsapp')}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
