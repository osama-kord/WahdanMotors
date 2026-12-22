import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'
import { loadSiteInfo } from '../utils/siteInfo'
import { getAttribution } from '../utils/attribution'
import { normalizePhone, phoneKind, waLink } from '../utils/whatsapp'
import { Bidi, Ltr } from '../utils/bidi'
import { formatDate, formatClock } from '../utils/dates'
import DateSelect from '../components/DateSelect'
import Plate from '../components/Plate'
import { prepareImageWithThumb } from '../utils/imageUpload'

const MAX_PHOTOS = 3

const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function validDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v || '') && v >= todayStr() ? v : ''
}

export default function Booking() {
  const { t, i18n } = useTranslation()
  const [params] = useSearchParams()
  const isAr = i18n.language === 'ar'

  const [dateKey, setDateKey] = useState(0)
  const [services, setServices] = useState([])
  const [form, setForm] = useState({
    service: params.get('service') || '',
    // جاي من «أقرب ميعاد فاضي» في الرئيسية: التاريخ والوقت متختارين جاهز
    preferred_date: validDate(params.get('date')),
    preferred_time: validDate(params.get('date')) && /^\d{2}:\d{2}$/.test(params.get('time') || '') ? params.get('time') : '',
    customer_name: '',
    phone: '',
    car_type: '',
    car_model: '',
    plate_number: '',
    // جاي من «احجز العرض»: اسم العرض بيتكتب في الملاحظات عشان الورشة تعرف
    notes: (params.get('note') || '').slice(0, 200),
  })
  const [errors, setErrors] = useState({})
  const [state, setState] = useState('idle')
  const [submitError, setSubmitError] = useState('')
  const [bookingId, setBookingId] = useState(null)
  const [confirmed, setConfirmed] = useState(null)
  const [waNumber, setWaNumber] = useState('')
  // صور المشكلة (اختياري): بتتضغط لـ WebP في الموبايل لحظة الاختيار، فالإرسال بيبقى سريع
  const [photos, setPhotos] = useState([])
  const [photosBusy, setPhotosBusy] = useState(false)
  const photosRef = useRef(photos)
  useEffect(() => { photosRef.current = photos }, [photos])
  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.preview)), [])

  const addPhotos = async (e) => {
    const files = Array.from(e.target.files || []).slice(0, MAX_PHOTOS - photos.length)
    e.target.value = ''
    if (!files.length) return
    setPhotosBusy(true)
    setErrors((er) => ({ ...er, photos: undefined }))
    const ready = []
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue
      const { image, thumb } = await prepareImageWithThumb(f)
      ready.push({ id: `${Date.now()}-${Math.random()}`, image, thumb, preview: URL.createObjectURL(thumb || image) })
    }
    setPhotos((cur) => [...cur, ...ready].slice(0, MAX_PHOTOS))
    setPhotosBusy(false)
  }
  const removePhoto = (id) =>
    setPhotos((cur) => {
      const gone = cur.find((p) => p.id === id)
      if (gone) URL.revokeObjectURL(gone.preview)
      return cur.filter((p) => p.id !== id)
    })

  useEffect(() => {
    loadSiteInfo('ar').then((d) => setWaNumber(d?.whatsapp || ''))
  }, [])
  const [slots, setSlots] = useState(null)
  const [slotsState, setSlotsState] = useState('idle')

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  // جاي من «احجز العرض»: بنجيب العرض عشان العميل يشوف هو حاجز على إيه، ورقمه بيتبعت مع الحجز
  const offerParam = /^\d+$/.test(params.get('offer') || '') ? params.get('offer') : ''
  const [offer, setOffer] = useState(null)
  useEffect(() => {
    if (!offerParam) return
    api.get('/offers/')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : res.data?.results || []
        setOffer(list.find((o) => String(o.id) === offerParam) || null)
      })
      .catch(() => {})
  }, [offerParam])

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
      const payload = { ...form, ...getAttribution(window.location.search), ...(offer ? { offer: offer.id } : {}) }
      let body = payload
      if (photos.length) {
        // فيه صور: multipart، والمصغّرة بنفس رقم الصورة عشان السيرفر يربطهم صح
        body = new FormData()
        Object.entries(payload).forEach(([k, v]) => v != null && body.append(k, v))
        photos.forEach((p, i) => {
          body.append(`photos[${i}]`, p.image)
          if (p.thumb) body.append(`photos_thumb[${i}]`, p.thumb)
        })
      }
      const res = await api.post('/bookings/', body, photos.length ? { timeout: 120000 } : undefined)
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
            // photos.0 / photos_thumb.1 ... كلهم بيظهروا تحت خانة الصور
            const k = key.startsWith('photos') ? 'photos' : key
            fieldErrors[k] = fieldErrors[k] || (Array.isArray(v) ? v[0] : String(v))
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
        <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400">
            {t('booking.successTitle')}
          </h1>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-300">{t('booking.successNumber')}</p>
          <p className="font-display text-4xl font-extrabold text-slate-950 dark:text-white" dir="ltr">#{bookingId}</p>
          {confirmed && (
            <dl className="mx-auto mt-4 max-w-xs space-y-1 text-start text-sm text-slate-800 dark:text-slate-200">
              {confirmed.service && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confService')}:</dt><dd>{confirmed.service}</dd></div>}
              {confirmed.date && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confWhen')}:</dt><dd>{formatDate(confirmed.date, isAr, true)} {isAr ? 'الساعة' : 'at'} <Ltr>{formatClock(confirmed.time, isAr)}</Ltr></dd></div>}
              {confirmed.car && <div className="flex flex-wrap gap-x-1"><dt className="font-bold">{t('booking.confCar')}:</dt><dd>{confirmed.car}</dd></div>}
            </dl>
          )}
          <p className="mt-4 text-slate-600 dark:text-slate-300">{t('booking.successNext')}</p>
          {waHref && (
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-700 px-6 font-bold text-white hover:bg-emerald-800"
            >
              {t('booking.sendWhatsapp')}
            </a>
          )}
          <button
            onClick={() => {
              setState('idle')
              setForm({ ...form, preferred_date: '', preferred_time: '', notes: '' })
              photos.forEach((p) => URL.revokeObjectURL(p.preview))
              setPhotos([])
              setDateKey((k) => k + 1)
            }}
            className="mt-6 rounded-lg bg-signal-500 px-6 py-2.5 font-bold text-white hover:bg-signal-600"
          >
            {t('booking.newBooking')}
          </button>
        </div>
      </section>
    )
  }

  const field = (key, label, props = {}, required = true, hint = '') => (
    <div>
      <label htmlFor={`bk-${key}`} className="mb-1 block text-sm font-semibold">
        {label}
        {required && <span className="text-red-700 dark:text-red-400"> *</span>}
      </label>
      <input id={`bk-${key}`} className={inputClass} value={form[key]} onChange={set(key)} aria-invalid={errors[key] ? true : undefined} {...props} />
      {hint && !errors[key] && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400"><Bidi text={hint} /></p>}
      {errors[key] && <p className="mt-1 text-sm text-red-700 dark:text-red-400"><Bidi text={errors[key]} /></p>}
    </div>
  )

  const chosenService = services.find((s) => String(s.id) === String(form.service))
  const legend = 'mb-4 font-display text-lg font-bold text-slate-950 dark:text-white'
  const box = 'rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900'

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold text-slate-950 sm:text-4xl dark:text-white">{t('booking.title')}</h1>
      <p className="mt-2 max-w-xl text-slate-600 dark:text-slate-300">{t('booking.subtitle')}</p>

      {offer && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-signal-500/40 bg-signal-500/10 px-4 py-3 text-sm">
          <p className="font-bold text-slate-900 dark:text-white">
            🏷️ {isAr ? 'بتحجز على عرض:' : 'Booking the offer:'} <Bidi text={isAr ? offer.title_ar : offer.title_en || offer.title_ar} />
            {offer.price != null && <span className="ms-2 text-signal-600 dark:text-signal-400"><Ltr>{Number(offer.price).toLocaleString('en-US')}</Ltr> {isAr ? 'جنيه' : 'EGP'}</span>}
          </p>
          <button type="button" onClick={() => setOffer(null)} className="text-xs font-bold text-slate-600 underline dark:text-slate-300">
            {isAr ? 'احجز من غير العرض' : 'Book without the offer'}
          </button>
        </div>
      )}
      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
      <form onSubmit={submit} className="grid gap-6" noValidate>
        <fieldset className={`${box} grid gap-5 sm:grid-cols-2`}>
          <legend className="sr-only">{isAr ? 'الخدمة والميعاد' : 'Service and time'}</legend>
          <h2 aria-hidden="true" className={`${legend} sm:col-span-2 mb-0`}>{isAr ? 'الخدمة والميعاد' : 'Service and time'}</h2>
        <div className="sm:col-span-2">
          <label htmlFor="bk-service" className="mb-1 block text-sm font-semibold">
            {t('booking.service')}
            <span className="text-red-700 dark:text-red-400"> *</span>
          </label>
          <select id="bk-service" className={inputClass} value={form.service} onChange={set('service')}>
            <option value="">{t('booking.chooseService')}</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {isAr ? s.name_ar : s.name_en}
              </option>
            ))}
          </select>
          {errors.service && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{errors.service}</p>}
        </div>

        <div className="sm:col-span-2">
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
              {isAr ? 'المركز مقفول في اليوم ده — اختار يوم تاني' : 'The center is closed that day — pick another day'}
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
                      aria-pressed={selected}
                      className={`min-h-11 rounded-lg border px-4 text-sm font-bold tabular transition-colors ${
                        selected
                          ? 'border-plate-700 bg-plate-700 text-white dark:border-band dark:bg-band dark:text-slate-950'
                          : s.available
                            ? 'border-slate-300 bg-white text-slate-800 hover:border-plate-500 hover:text-plate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100'
                            : 'cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400 line-through dark:border-slate-800 dark:bg-transparent dark:text-slate-500'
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
        </fieldset>

        <fieldset className={`${box} grid gap-5 sm:grid-cols-2`}>
          <legend className="sr-only">{isAr ? 'بياناتك وبيانات العربية' : 'You and your car'}</legend>
          <h2 aria-hidden="true" className={`${legend} sm:col-span-2 mb-0`}>{isAr ? 'بياناتك وبيانات العربية' : 'You and your car'}</h2>
        {field('customer_name', t('booking.name'), { type: 'text', autoComplete: 'name' })}
        {field('phone', t('booking.phone'), { type: 'tel', dir: 'ltr', inputMode: 'tel', autoComplete: 'tel', placeholder: '01012345678' }, true, t('booking.phoneHint'))}
        {field('car_type', t('booking.carType'), { type: 'text', placeholder: t('booking.carTypePlaceholder') })}
        {field('car_model', t('booking.carModel'), { type: 'text', placeholder: t('booking.carModelPlaceholder') })}
        {field('plate_number', t('booking.plate'), { type: 'text', placeholder: isAr ? 'مثال: ق ل م ٤٨٢٧' : 'e.g. ق ل م 4827' }, false)}
        <div className="sm:col-span-2">
          <label htmlFor="bk-notes" className="mb-1 block text-sm font-semibold">{t('booking.notes')}</label>
          <textarea
            id="bk-notes"
            className={inputClass}
            rows={3}
            maxLength={1000}
            value={form.notes}
            onChange={set('notes')}
            placeholder={t('booking.notesPlaceholder')}
          />
        </div>

        <div className="sm:col-span-2">
          <p className="mb-1 block text-sm font-semibold">
            {isAr ? 'صور المشكلة' : 'Photos of the problem'}{' '}
            <span className="font-normal text-slate-500 dark:text-slate-400">{isAr ? '(اختياري)' : '(optional)'}</span>
          </p>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">
            {isAr ? `لو فيه صوت أو لمبة منورة أو تسريب، صوّره وابعته (لحد ${MAX_PHOTOS} صور).` : `A warning light, a leak, a dent: snap it (up to ${MAX_PHOTOS}).`}
          </p>
          {photos.length > 0 && (
            <ul className="mb-3 flex flex-wrap gap-3">
              {photos.map((p, i) => (
                <li key={p.id} className="relative">
                  <img src={p.preview} alt={isAr ? `صورة ${i + 1}` : `Photo ${i + 1}`} className="h-24 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
                  <button
                    type="button"
                    onClick={() => removePhoto(p.id)}
                    aria-label={isAr ? `شيل صورة ${i + 1}` : `Remove photo ${i + 1}`}
                    className="absolute -top-2 -end-2 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 text-lg font-bold leading-none text-white shadow ring-2 ring-white dark:ring-slate-900"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {photosBusy && <p className="mb-2 text-sm text-slate-600 dark:text-slate-300" role="status">{isAr ? 'بنجهّز الصور...' : 'Preparing photos...'}</p>}
          {photos.length < MAX_PHOTOS && (
            <div className="flex flex-wrap gap-2">
              <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:border-plate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${photosBusy ? 'pointer-events-none opacity-60' : ''}`}>
                {isAr ? '📷 صوّر' : '📷 Take photo'}
                <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={addPhotos} disabled={photosBusy} />
              </label>
              <label className={`inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 hover:border-plate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${photosBusy ? 'pointer-events-none opacity-60' : ''}`}>
                {isAr ? '🖼️ من الصور' : '🖼️ From gallery'}
                <input type="file" accept="image/*" multiple className="sr-only" onChange={addPhotos} disabled={photosBusy} />
              </label>
            </div>
          )}
          {errors.photos && <p className="mt-1 text-sm text-red-700 dark:text-red-400"><Bidi text={errors.photos} /></p>}
        </div>

        </fieldset>

        {submitError && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
            {submitError}
          </p>
        )}

        <button
          type="submit"
          disabled={state === 'submitting' || photosBusy}
          className="min-h-13 rounded-lg bg-signal-500 px-6 text-lg font-bold text-white transition-colors hover:bg-signal-600 disabled:opacity-60"
        >
          {state === 'submitting' ? t('booking.submitting') : t('booking.submit')}
        </button>
      </form>

      {/* What the customer is about to send, built up as they fill the form. */}
      <aside aria-label={isAr ? 'ملخص الحجز' : 'Booking summary'} className="rounded-xl bg-plate-700 p-6 text-white lg:sticky lg:top-24 dark:bg-plate-900">
        <h2 className="font-display text-lg font-bold">{isAr ? 'ملخص الحجز' : 'Your booking'}</h2>
        <dl className="mt-4 space-y-4 text-sm">
          <div>
            <dt className="text-plate-200">{t('booking.confService')}</dt>
            <dd className="mt-0.5 font-semibold">{chosenService ? (isAr ? chosenService.name_ar : chosenService.name_en || chosenService.name_ar) : '—'}</dd>
          </div>
          <div>
            <dt className="text-plate-200">{t('booking.confWhen')}</dt>
            <dd className="mt-0.5 font-semibold">
              {form.preferred_date ? formatDate(form.preferred_date, isAr, true) : '—'}
              {form.preferred_time && <> · <Ltr>{formatClock(form.preferred_time, isAr)}</Ltr></>}
            </dd>
          </div>
          <div>
            <dt className="text-plate-200">{t('booking.confCar')}</dt>
            <dd className="mt-0.5 font-semibold">{[form.car_type, form.car_model].filter(Boolean).join(' ') || '—'}</dd>
          </div>
        </dl>
        {form.plate_number.trim() && (
          <div className="mt-5 border-t border-white/15 pt-5">
            <Plate value={form.plate_number} size="md" />
          </div>
        )}
        <p className="mt-5 border-t border-white/15 pt-4 text-sm leading-relaxed text-plate-100">{isAr ? 'بعد ما تبعت الحجز هنكلمك نأكد الميعاد.' : 'After you send it, we will call you to confirm the time.'}</p>
      </aside>
      </div>
    </section>
  )
}