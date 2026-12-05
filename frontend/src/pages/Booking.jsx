import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'
import { loadSiteInfo } from '../utils/siteInfo'
import { normalizePhone, phoneKind, waLink } from '../utils/whatsapp'
import { Bidi, Ltr } from '../utils/bidi'
import { formatDate, formatClock } from '../utils/dates'
import DateSelect from '../components/DateSelect'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-amber-900'

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function Booking() {
  const { t, i18n } = useTranslation()
  const [params] = useSearchParams()
  const isAr = i18n.language === 'ar'

  // مصدر الحجز: باراميترات الحملة اللي اللينك اتفتح بيها (فيسبوك وغيره)
  const utm = {
    source: (params.get('utm_source') || '').trim(),
    utm_medium: (params.get('utm_medium') || '').trim(),
    utm_campaign: (params.get('utm_campaign') || '').trim(),
  }

  const [dateKey, setDateKey] = useState(0)
  const [services, setServices] = useState([])
  const [form, setForm] = useState({
    service: params.get('service') || '',
    preferred_date: '',
    preferred_time: '',
    customer_name: '',
    phone: '',
    car_type: '',
    car_model: '',
    plate_number: '',
    notes: '',
  })
  const [errors, setErrors] = useState({})
  const [state, setState] = useState('idle')
  const [submitError, setSubmitError] = useState('')
  const [bookingId, setBookingId] = useState(null)
  const [confirmed, setConfirmed] = useState(null)
  const [waNumber, setWaNumber] = useState('')

  useEffect(() => {
    loadSiteInfo('ar').then((d) => setWaNumber(d?.whatsapp || ''))
  }, [])
  const [slots, setSlots] = useState(null)
  const [slotsState, setSlotsState] = useState('idle')

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  // المواعيد المتاحة: بنسأل الورشة عن سعة اليوم المختار
  useEffect(() => {
    if (!form.preferred_date) {
      setSlots(null)
      setSlotsState('idle')
      return
    }
    setSlotsState('loading')
    api
      .get('/availability/', { params: { date: form.preferred_date } })
      .then((res) => {
        setSlots(res.data)
        setSlotsState('ready')
      })
      .catch(() => {
        setSlots(null)
        setSlotsState('error')
      })
  }, [form.preferred_date])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const validate = () => {
    const errs = {}
    for (const key of ['service', 'preferred_date', 'preferred_time', 'customer_name', 'phone', 'car_type', 'car_model']) {
      if (!form[key].trim()) errs[key] = t('booking.required')
    }
    const phone = form.phone.trim()
    if (phone && !phoneKind(normalizePhone(phone))) {
      errs.phone = t('booking.invalidPhone')
    }
    if (form.preferred_date && form.preferred_date < todayStr()) {
      errs.preferred_date = t('booking.pastDate')
    }
    if (slots && form.preferred_time) {
      const chosen = slots.slots.find((s) => s.time === form.preferred_time)
      if (!chosen || !chosen.available) {
        errs.preferred_time = isAr ? 'الميعاد ده مكتمل، اختار ميعاد تاني' : 'That slot is full, pick another'
      }
    }
    setErrors(errs)
    if (Object.keys(errs).length > 0) {
      setSubmitError(
        isAr
          ? `فيه ${Object.keys(errs).length} حقل مطلوب ناقص أو غلط — الحقول المعلّمة بالأحمر`
          : `${Object.keys(errs).length} required field(s) missing or invalid — see the red fields`,
      )
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      setSubmitError('')
    }
    return Object.keys(errs).length === 0
  }

  const submitLock = useRef(false)
  const submit = async (e) => {
    e.preventDefault()
    if (submitLock.current) return
    if (!validate()) return
    submitLock.current = true
    setState('submitting')
    setSubmitError('')
    try {
      const res = await api.post('/bookings/', { ...form, ...utm })
      setBookingId(res.data.id)
      const svc = services.find((x) => String(x.id) === String(form.service))
      setConfirmed({
        service: svc ? (svc.name_ar || svc.name_en) : '',
        date: form.preferred_date,
        time: form.preferred_time,
        name: form.customer_name,
        car: [form.car_type, form.car_model, form.plate_number].filter(Boolean).join(' '),
      })
      setState('success')
    } catch (err) {
      if (err.response) {
        const data = err.response.data
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          const fieldErrors = {}
          Object.keys(data).forEach((key) => {
            const v = data[key]
            fieldErrors[key] = Array.isArray(v) ? v[0] : String(v)
          })
          setErrors(fieldErrors)
          setSubmitError(
            isAr ? 'السيرفر رفض البيانات — راجع الحقول المعلّمة بالأحمر' : 'The server rejected the data — check the red fields',
          )
        } else {
          setSubmitError(`${isAr ? 'خطأ من السيرفر' : 'Server error'} (${err.response.status})`)
        }
      } else if (err.code === 'ECONNABORTED') {
        setSubmitError(isAr ? 'الإرسال خد وقت طويل — جرّب تاني' : 'The request timed out — please try again')
      } else {
        setSubmitError(
          isAr
            ? 'مش قادرين نوصل للسيرفر — اتأكد من اتصال النت وجرّب تاني. بياناتك لسه موجودة.'
            : 'Could not reach the server — check your connection and try again. Your details are still here.',
        )
      }
      submitLock.current = false
      setState('error')
    }
  }

  const waText = confirmed
    ? [
        `أهلاً، أنا ${confirmed.name}. حجزت موعد صيانة رقم ${bookingId}.`,
        confirmed.service && `الخدمة: ${confirmed.service}`,
        confirmed.date && `الميعاد: ${formatDate(confirmed.date, true, true)} الساعة ${formatClock(confirmed.time, true)}`.trim(),
        confirmed.car && `العربية: ${confirmed.car}`,
      ].filter(Boolean).join('\n')
    : ''
  const waHref = waLink(waNumber, waText)

  if (state === 'success') {
    return (
      <section className="mx-auto max-w-xl px-4 py-24 text-center">
        <div className="rounded-2xl border border-green-200 bg-green-50 p-10 dark:border-green-900 dark:bg-green-950">
          <h1 className="text-2xl font-black text-green-700 dark:text-green-400">
            {t('booking.successTitle')}
          </h1>
          <p className="mt-4 text-sm text-green-800 dark:text-green-300">{t('booking.successNumber')}</p>
          <p className="text-4xl font-black text-green-700 dark:text-green-400" dir="ltr">#{bookingId}</p>
          {confirmed && (
            <dl className="mx-auto mt-4 max-w-xs space-y-1 text-start text-sm text-green-900 dark:text-green-200">
              {confirmed.service && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confService')}:</dt><dd>{confirmed.service}</dd></div>}
              {confirmed.date && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confWhen')}:</dt><dd>{formatDate(confirmed.date, isAr, true)} {isAr ? 'الساعة' : 'at'} <Ltr>{formatClock(confirmed.time, isAr)}</Ltr></dd></div>}
              {confirmed.car && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confCar')}:</dt><dd>{confirmed.car}</dd></div>}
            </dl>
          )}
          <p className="mt-4 text-green-800 dark:text-green-300">{t('booking.successNext')}</p>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 font-bold text-white hover:bg-emerald-800"
            >
              {t('booking.sendWhatsapp')}
            </a>
          )}
          <button
            onClick={() => {
              setState('idle')
              setForm({ ...form, preferred_date: '', preferred_time: '', notes: '' })
              setDateKey((k) => k + 1)
            }}
            className="mt-6 rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-slate-950 hover:bg-amber-600"
          >
            {t('booking.newBooking')}
          </button>
        </div>
      </section>
    )
  }

  const field = (key, label, props = {}, required = true, hint = '') => (
    <div>
      <label className="mb-1 block text-sm font-semibold">
        {label}
        {required && <span className="text-red-700 dark:text-red-400"> *</span>}
      </label>
      <input className={inputClass} value={form[key]} onChange={set(key)} {...props} />
      {hint && !errors[key] && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400"><Bidi text={hint} /></p>}
      {errors[key] && <p className="mt-1 text-sm text-red-700 dark:text-red-400"><Bidi text={errors[key]} /></p>}
    </div>
  )

  return (
    <section className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-black">{t('booking.title')}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">{t('booking.subtitle')}</p>

      <form onSubmit={submit} className="mt-8 grid gap-5 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-semibold">
            {t('booking.service')}
            <span className="text-red-700 dark:text-red-400"> *</span>
          </label>
          <select className={inputClass} value={form.service} onChange={set('service')}>
            <option value="">{t('booking.chooseService')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {isAr ? s.name_ar : s.name_en}
              </option>
            ))}
          </select>
          {errors.service && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{errors.service}</p>}
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            {t('booking.date')}
            <span className="text-red-700 dark:text-red-400"> *</span>
          </label>
          <DateSelect
            key={dateKey}
            value={form.preferred_date}
            onChange={(v) => { setForm((f) => ({ ...f, preferred_date: v, preferred_time: '' })) }}
            isAr={isAr}
            minYear={new Date().getFullYear()}
            maxYear={new Date().getFullYear() + 1}
            labels={isAr ? { day: 'اليوم', month: 'الشهر', year: 'السنة' } : { day: 'Day', month: 'Month', year: 'Year' }}
            error={errors.preferred_date && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{errors.preferred_date}</p>}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-semibold">
            {t('booking.time')}
            <span className="text-red-700 dark:text-red-400"> *</span>
          </label>
          {!form.preferred_date && (
            <p className="text-sm text-slate-500 dark:text-slate-400">{isAr ? 'اختار التاريخ الأول عشان نشوف المواعيد المتاحة' : 'Pick the date first to see open slots'}</p>
          )}
          {slotsState === 'loading' && <p className="text-sm text-slate-500 dark:text-slate-400">{isAr ? 'بنجيب المواعيد...' : 'Loading slots...'}</p>}
          {slotsState === 'error' && (
            <p className="text-sm text-red-700 dark:text-red-400">{isAr ? 'مش قادرين نجيب المواعيد — جرّب تاني' : 'Could not load slots — try again'}</p>
          )}
          {slots && !slots.is_working_day && (
            <p className="text-sm font-semibold text-red-700 dark:text-red-400">
              {isAr ? 'الورشة مغلقة في اليوم ده — اختار يوم تاني' : 'The workshop is closed that day — pick another day'}
            </p>
          )}
          {slots && slots.is_working_day && (
            <>
              <div className="flex flex-wrap gap-2">
                {slots.slots.map((s) => {
                  const selected = form.preferred_time === s.time
                  return (
                    <button
                      key={s.time}
                      type="button"
                      disabled={!s.available}
                      onClick={() => setForm({ ...form, preferred_time: s.time })}
                      className={`rounded-xl border px-4 py-2 text-sm font-bold transition ${
                        selected
                          ? 'border-amber-500 bg-orange-700 text-white'
                          : s.available
                            ? 'border-slate-300 hover:border-amber-500 dark:border-slate-700'
                            : 'cursor-not-allowed border-slate-200 text-slate-500 dark:text-slate-400 line-through dark:border-slate-800'
                      }`}
                    >
                      <Ltr>{formatClock(s.time, isAr)}</Ltr>
                    </button>
                  )
                })}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? <>مواعيد العمل من <Ltr>{formatClock(slots.open_time, true)}</Ltr> إلى <Ltr>{formatClock(slots.close_time, true)}</Ltr>. الأوقات المشطوبة مكتملة.</>
                  : <>Working hours <Ltr>{formatClock(slots.open_time, false)}</Ltr> to <Ltr>{formatClock(slots.close_time, false)}</Ltr>. Crossed-out slots are full.</>}
              </p>
            </>
          )}
          {errors.preferred_time && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{errors.preferred_time}</p>}
        </div>
        {field('customer_name', t('booking.name'), { type: 'text' })}
        {field('phone', t('booking.phone'), { type: 'tel', dir: 'ltr', inputMode: 'tel', placeholder: '01012345678' }, true, t('booking.phoneHint'))}
        {field('car_type', t('booking.carType'), { type: 'text', placeholder: t('booking.carTypePlaceholder') })}
        {field('car_model', t('booking.carModel'), { type: 'text', placeholder: t('booking.carModelPlaceholder') })}
        {field('plate_number', t('booking.plate'), { type: 'text' }, false)}

        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-semibold">{t('booking.notes')}</label>
          <textarea
            className={inputClass}
            rows={3}
            maxLength={1000}
            value={form.notes}
            onChange={set('notes')}
            placeholder={t('booking.notesPlaceholder')}
          />
        </div>

        {submitError && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:bg-red-950 dark:text-red-300 sm:col-span-2">
            {submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={state === 'submitting'}
          className="rounded-xl bg-amber-500 px-6 py-3 text-lg font-bold text-slate-950 transition hover:bg-amber-600 disabled:opacity-60 sm:col-span-2"
        >
          {state === 'submitting' ? t('booking.submitting') : t('booking.submit')}
        </button>
      </form>
    </section>
  )
}