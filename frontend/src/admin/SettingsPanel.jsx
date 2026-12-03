import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const DAYS = [
  { value: 0, ar: 'الاثنين', en: 'Monday' },
  { value: 1, ar: 'الثلاثاء', en: 'Tuesday' },
  { value: 2, ar: 'الأربعاء', en: 'Wednesday' },
  { value: 3, ar: 'الخميس', en: 'Thursday' },
  { value: 4, ar: 'الجمعة', en: 'Friday' },
  { value: 5, ar: 'السبت', en: 'Saturday' },
  { value: 6, ar: 'الأحد', en: 'Sunday' },
]

const T = {
  ar: {
    title: 'إعدادات الورشة',
    subtitle: 'أيام العمل والساعات ومدة الميعاد وعدد العربيات. أي تغيير هنا بيتطبق على صفحة الحجز فورًا.',
    days: 'أيام العمل',
    hours: 'ساعات العمل',
    open: 'بداية العمل',
    close: 'نهاية العمل',
    slot: 'مدة الميعاد',
    minutes: 'دقيقة',
    perSlot: 'أقصى عدد عربيات في نفس الميعاد',
    perDay: 'أقصى عدد عربيات في اليوم',
    save: 'حفظ الإعدادات',
    saving: 'جاري الحفظ...',
    saved: 'تم الحفظ، وصفحة الحجز بقت على الإعدادات الجديدة.',
    error: 'حصلت مشكلة، جرّب تاني',
    loadError: 'مش قادر أجيب الإعدادات، جرّب تحديث الصفحة.',
    note: 'لو اليوم مش متعلم عليه، العميل مش هيقدر يحجز فيه.',
    slotNote: 'المواعيد اللي بتظهر للعميل بتتحسب من بداية العمل بالمدة دي.',
    intervalTitle: 'فاصل الصيانة',
    intervalMonths: 'كل كام شهر',
    intervalKm: 'أو كل كام كيلومتر',
    months: 'شهر',
    km: 'كم',
    intervalNote: 'لما أمر شغل يتقفل، موعد الصيانة القادم بيتحسب من تاريخ الإغلاق بالفاصل ده. والعربية بتظهر مستحقة برضه لو عدّادها عدّى الفاصل بالكيلومترات من آخر صيانة.',
  },
  en: {
    title: 'Workshop settings',
    subtitle: 'Working days, hours, slot length and capacity. Any change applies to the booking page immediately.',
    days: 'Working days',
    hours: 'Opening hours',
    open: 'Opens',
    close: 'Closes',
    slot: 'Slot length',
    minutes: 'minutes',
    perSlot: 'Max cars per slot',
    perDay: 'Max cars per day',
    save: 'Save settings',
    saving: 'Saving...',
    saved: 'Saved. The booking page now uses the new settings.',
    error: 'Something went wrong, try again',
    loadError: 'Could not load settings, refresh the page.',
    note: 'Days left unchecked cannot be booked by customers.',
    slotNote: 'Slots shown to customers are generated from the opening time using this length.',
    intervalTitle: 'Service interval',
    intervalMonths: 'Every N months',
    intervalKm: 'or every N kilometres',
    months: 'months',
    km: 'km',
    intervalNote: 'Closing a work order sets the next service date from the closing date using this interval. A car also shows as due when its odometer passes the interval since the last service.',
  },
}

export default function SettingsPanel() {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const [form, setForm] = useState(null)
  const [state, setState] = useState('loading')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [errors, setErrors] = useState({})

  const load = useCallback(async () => {
    setState('loading')
    try {
      const { data } = await api.get('/admin/workshop/settings/')
      setForm({ ...data, working_days: (data.working_days || []).map(Number) })
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const toggleDay = (day) => {
    setForm((f) => ({
      ...f,
      working_days: f.working_days.includes(day)
        ? f.working_days.filter((d) => d !== day)
        : [...f.working_days, day].sort((a, b) => a - b),
    }))
  }

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMsg('')
    setErrors({})
    try {
      const { data } = await api.patch('/admin/workshop/settings/', {
        daily_capacity: Number(form.daily_capacity),
        max_per_slot: Number(form.max_per_slot),
        slot_minutes: Number(form.slot_minutes),
        open_time: form.open_time,
        close_time: form.close_time,
        working_days: form.working_days,
        service_interval_months: Number(form.service_interval_months),
        service_interval_km: Number(form.service_interval_km),
      })
      setForm({ ...data, working_days: (data.working_days || []).map(Number) })
      setMsg(L.saved)
    } catch (err) {
      const data = err?.response?.data
      setErrors(data && typeof data === 'object' ? data : {})
      setMsg(L.error)
    } finally {
      setSaving(false)
    }
  }

  if (state === 'loading') return <p className="mt-6 text-sm text-slate-500">...</p>
  if (state === 'error')
    return (
      <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
        <p>{L.loadError}</p>
        <button onClick={load} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white">
          {L.save}
        </button>
      </div>
    )

  const fieldError = (key) => (Array.isArray(errors[key]) ? errors[key][0] : errors[key])

  return (
    <div className="mt-6 max-w-3xl">
      <p className="mt-1 text-sm text-slate-500">{L.subtitle}</p>

      <form onSubmit={save} className="mt-4 grid gap-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-black">{L.days}</h3>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {DAYS.map((d) => {
              const on = form.working_days.includes(d.value)
              return (
                <button
                  type="button"
                  key={d.value}
                  onClick={() => toggleDay(d.value)}
                  className={`rounded-xl border px-3 py-2 text-sm font-bold transition ${
                    on
                      ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                      : 'border-slate-300 text-slate-500 dark:border-slate-700 dark:text-slate-400'
                  }`}
                >
                  {d[i18n.language === 'ar' ? 'ar' : 'en']}
                </button>
              )
            })}
          </div>
          {fieldError('working_days') && <p className="mt-1 text-sm text-red-500">{fieldError('working_days')}</p>}
          <p className="mt-1 text-xs text-slate-500">{L.note}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-slate-500">{L.open}</label>
            <input
              type="time"
              className={inputClass}
              value={form.open_time}
              onChange={(e) => setForm({ ...form, open_time: e.target.value })}
            />
            {fieldError('open_time') && <p className="mt-1 text-sm text-red-500">{fieldError('open_time')}</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500">{L.close}</label>
            <input
              type="time"
              className={inputClass}
              value={form.close_time}
              onChange={(e) => setForm({ ...form, close_time: e.target.value })}
            />
            {fieldError('close_time') && <p className="mt-1 text-sm text-red-500">{fieldError('close_time')}</p>}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="text-xs font-bold text-slate-500">{L.slot}</label>
            <select
              className={inputClass}
              value={form.slot_minutes}
              onChange={(e) => setForm({ ...form, slot_minutes: Number(e.target.value) })}
            >
              {[30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} {L.minutes}
                </option>
              ))}
            </select>
            {fieldError('slot_minutes') && <p className="mt-1 text-sm text-red-500">{fieldError('slot_minutes')}</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500">{L.perSlot}</label>
            <input
              type="number"
              min="1"
              max="20"
              className={inputClass}
              value={form.max_per_slot}
              onChange={(e) => setForm({ ...form, max_per_slot: e.target.value })}
            />
            {fieldError('max_per_slot') && <p className="mt-1 text-sm text-red-500">{fieldError('max_per_slot')}</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500">{L.perDay}</label>
            <input
              type="number"
              min="1"
              max="60"
              className={inputClass}
              value={form.daily_capacity}
              onChange={(e) => setForm({ ...form, daily_capacity: e.target.value })}
            />
            {fieldError('daily_capacity') && <p className="mt-1 text-sm text-red-500">{fieldError('daily_capacity')}</p>}
          </div>
        </div>
        <p className="text-xs text-slate-500">{L.slotNote}</p>

        <div>
          <h3 className="text-sm font-black">{L.intervalTitle}</h3>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500">{L.intervalMonths}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="36"
                  className={inputClass}
                  value={form.service_interval_months}
                  onChange={(e) => setForm({ ...form, service_interval_months: e.target.value })}
                />
                <span className="text-xs font-bold text-slate-500">{L.months}</span>
              </div>
              {fieldError('service_interval_months') && (
                <p className="mt-1 text-sm text-red-500">{fieldError('service_interval_months')}</p>
              )}
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500">{L.intervalKm}</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1000"
                  max="100000"
                  step="1000"
                  className={inputClass}
                  value={form.service_interval_km}
                  onChange={(e) => setForm({ ...form, service_interval_km: e.target.value })}
                />
                <span className="text-xs font-bold text-slate-500">{L.km}</span>
              </div>
              {fieldError('service_interval_km') && (
                <p className="mt-1 text-sm text-red-500">{fieldError('service_interval_km')}</p>
              )}
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">{L.intervalNote}</p>
        </div>

        {msg && (
          <p className={`text-sm font-semibold ${errors && Object.keys(errors).length ? 'text-red-500' : 'text-emerald-600'}`}>
            {msg}
          </p>
        )}

        <div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-60"
          >
            {saving ? L.saving : L.save}
          </button>
        </div>
      </form>
    </div>
  )
}
