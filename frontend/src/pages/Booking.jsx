import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'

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
  const [bookingId, setBookingId] = useState(null)

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const validate = () => {
    const errs = {}
    for (const key of ['service', 'preferred_date', 'preferred_time', 'customer_name', 'phone', 'car_type', 'car_model']) {
      if (!form[key].trim()) errs[key] = t('booking.required')
    }
    const phone = form.phone.replace(/[\s-]/g, '')
    if (form.phone && (!/^\d+$/.test(phone) || phone.length < 10)) {
      errs.phone = t('booking.invalidPhone')
    }
    if (form.preferred_date && form.preferred_date < todayStr()) {
      errs.preferred_date = t('booking.pastDate')
    }
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setState('submitting')
    try {
      const res = await api.post('/bookings/', form)
      setBookingId(res.data.id)
      setState('success')
    } catch {
      setState('error')
    }
  }

  if (state === 'success') {
    return (
      <section className="mx-auto max-w-xl px-4 py-24 text-center">
        <div className="rounded-2xl border border-green-200 bg-green-50 p-10 dark:border-green-900 dark:bg-green-950">
          <h1 className="text-2xl font-black text-green-700 dark:text-green-400">
            {t('booking.successTitle')}
          </h1>
          <p className="mt-3 text-green-800 dark:text-green-300">
            {t('booking.successBody', { id: bookingId })}
          </p>
          <button
            onClick={() => {
              setState('idle')
              setForm({ ...form, preferred_date: '', preferred_time: '', notes: '' })
            }}
            className="mt-6 rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-white hover:bg-amber-600"
          >
            {t('booking.newBooking')}
          </button>
        </div>
      </section>
    )
  }

  const field = (key, label, props = {}) => (
    <div>
      <label className="mb-1 block text-sm font-semibold">{label}</label>
      <input className={inputClass} value={form[key]} onChange={set(key)} {...props} />
      {errors[key] && <p className="mt-1 text-sm text-red-500">{errors[key]}</p>}
    </div>
  )

  return (
    <section className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="text-3xl font-black">{t('booking.title')}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">{t('booking.subtitle')}</p>

      <form onSubmit={submit} className="mt-8 grid gap-5 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-semibold">{t('booking.service')}</label>
          <select className={inputClass} value={form.service} onChange={set('service')}>
            <option value="">{t('booking.chooseService')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {isAr ? s.name_ar : s.name_en}
              </option>
            ))}
          </select>
          {errors.service && <p className="mt-1 text-sm text-red-500">{errors.service}</p>}
        </div>

        {field('preferred_date', t('booking.date'), { type: 'date', min: todayStr() })}
        {field('preferred_time', t('booking.time'), { type: 'time' })}
        {field('customer_name', t('booking.name'), { type: 'text' })}
        {field('phone', t('booking.phone'), { type: 'tel', dir: 'ltr', placeholder: '01xxxxxxxxx' })}
        {field('car_type', t('booking.carType'), { type: 'text', placeholder: t('booking.carTypePlaceholder') })}
        {field('car_model', t('booking.carModel'), { type: 'text', placeholder: t('booking.carModelPlaceholder') })}
        {field('plate_number', t('booking.plate'), { type: 'text' })}

        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-semibold">{t('booking.notes')}</label>
          <textarea
            className={inputClass}
            rows={3}
            value={form.notes}
            onChange={set('notes')}
            placeholder={t('booking.notesPlaceholder')}
          />
        </div>

        {state === 'error' && (
          <p className="text-sm text-red-500 sm:col-span-2">{t('booking.error')}</p>
        )}

        <button
          type="submit"
          disabled={state === 'submitting'}
          className="rounded-xl bg-amber-500 px-6 py-3 text-lg font-bold text-white transition hover:bg-amber-600 disabled:opacity-60 sm:col-span-2"
        >
          {state === 'submitting' ? t('booking.submitting') : t('booking.submit')}
        </button>
      </form>
    </section>
  )
}