import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { clearSiteInfo } from '../utils/siteInfo'
import TimeSelect from './TimeSelect'
import { useAddons } from './addons'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

function PublishCard() {
  const { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api.get('/admin/site-content/').then((r) => setOn(!!r.data.is_published)).catch(() => setOn(null))
  }, [])
  if (on === null) return null
  const flip = async () => {
    const next = !on
    const ok = await askConfirm(
      !ar
        ? (next
          ? 'This removes the demo banner and lets Google index the site. Make sure services, prices, address and hours are real. Continue?'
          : 'This brings back the demo banner and blocks indexing. Continue?')
        : next
        ? 'هتشيل البانر التجريبي وتسمح لجوجل يفهرس الموقع. اتأكد إن الخدمات والأسعار والعنوان والمواعيد حقيقية. تكمّل؟'
        : 'هيرجع البانر التجريبي ويتمنع الفهرسة. تكمّل؟',
    )
    if (!ok) return
    setBusy(true)
    try {
      const r = await api.patch('/admin/site-content/', { is_published: next })
      setOn(!!r.data.is_published)
      clearSiteInfo()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-6 max-w-3xl rounded-2xl lg:max-w-none border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-black">{ar ? 'الموقع جاهز للنشر' : 'Site ready to publish'}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {!ar
              ? (on
                ? 'On: the demo banner is hidden and the site may appear in Google.'
                : 'Off: the demo banner is shown and the site is blocked from indexing. Turn it on once the real services, prices and address are in.')
              : on
              ? 'شغّال: البانر التجريبي مخفي والموقع مسموح له يظهر في جوجل.'
              : 'مقفول: البانر التجريبي ظاهر والموقع ممنوع من الفهرسة. شغّله لما تدخل الخدمات والأسعار والعنوان الحقيقية.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          disabled={busy}
          onClick={flip}
          dir="ltr"
          className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? 'bg-green-600' : 'bg-slate-300 dark:bg-slate-700'}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'right-1' : 'left-1'}`} />
        </button>
      </div>
    </div>
  )
}

const ADDON_INFO = [
  { key: 'quotations', ar: 'المقايسات', en: 'Quotations',
    dar: 'عرض سعر للعميل قبل الشغل بنسخ وموافقة بند بند، ولينك يبعته للعميل.',
    den: 'Priced quotes for the customer before work, with versions, per-line approval and a share link.' },
  { key: 'inspections', ar: 'الفحص والتشخيص', en: 'Inspection',
    dar: 'قوائم فحص وصور ولينك تقرير للعميل.',
    den: 'Checklists, photos and a shareable report link.' },
  { key: 'technicians', ar: 'الفنيين والمهام', en: 'Technicians and tasks',
    dar: 'فنيين ومهام على أمر الشغل ومراجعة جودة قبل التسليم، ولازم المهام تتقفل قبل التسليم.',
    den: 'Technicians, tasks per work order and a quality review before delivery. Open tasks block delivery.' },
  { key: 'accounting', ar: 'الحسابات والمشتريات', en: 'Accounts and purchases',
    dar: 'مصروفات وموردين وفواتير شراء وربح كل أمر شغل.',
    den: 'Expenses, suppliers, purchase invoices and profit per work order.' },
  { key: 'warranty', ar: 'الضمان وما بعد البيع', en: 'Warranty',
    dar: 'مدة ضمان على الشغل والقطع، وربط الشكاوى بأمر سابق، وقرار قبول أو رفض المطالبة.',
    den: 'Warranty periods on labour and parts, linking complaints to earlier jobs, and accept or reject decisions.' },
  { key: 'stats', ar: 'الإحصائيات', en: 'Statistics',
    dar: 'شاشة أرقام الورشة: الإيراد، أكتر خدمة وقطعة، والعملاء اللي بيرجعوا.',
    den: 'The workshop numbers screen: revenue, top services and parts, returning customers.' },
  { key: 'audit', ar: 'سجل المراجعة', en: 'Audit log',
    dar: 'شاشة بتعرض مين عمل إيه ومتى. التسجيل شغال دايمًا حتى لو الشاشة مقفولة.',
    den: 'A screen showing who did what and when. Recording always continues even while the screen is hidden.' },
]

function AddonsCard() {
  const { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  const { addons, reload } = useAddons()
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const flip = async (key, next) => {
    setBusy(key)
    setErr('')
    try {
      await api.patch('/admin/addons/', { addons: { [key]: next } })
      await reload()
    } catch (e) {
      setErr(e?.response?.data?.detail || (ar ? 'ماقدرناش نحفظ التغيير' : 'Could not save the change'))
    } finally {
      setBusy('')
    }
  }
  return (
    <div className="mt-6 max-w-3xl rounded-2xl lg:max-w-none border border-slate-200 p-4 dark:border-slate-800">
      <h3 className="font-black">{ar ? 'الإضافات' : 'Add-ons'}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        {ar
          ? 'النظام الأساسي شغال دايمًا: الحجوزات وأوامر الشغل والعملاء والفواتير وقطع الغيار. شغّل الإضافة اللي محتاجها بس. لما تقفلها بتختفي من الشاشات وبياناتها بتفضل محفوظة.'
          : 'The core system is always on. Turn on only the add-ons you need. Switching one off hides it and keeps its data.'}
      </p>
      <ul className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
        {ADDON_INFO.map((a) => {
          const on = !!addons[a.key]
          return (
            <li key={a.key} className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="font-bold">{ar ? a.ar : a.en}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">{ar ? a.dar : a.den}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                aria-label={ar ? a.ar : a.en}
                disabled={busy === a.key}
                onClick={() => flip(a.key, !on)}
                dir="ltr"
                className={`relative h-8 w-14 shrink-0 rounded-full transition ${on ? 'bg-green-600' : 'bg-slate-300 dark:bg-slate-700'}`}
              >
                <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${on ? 'right-1' : 'left-1'}`} />
              </button>
            </li>
          )
        })}
      </ul>
      {err && <p className="mt-2 text-sm font-semibold text-red-700 dark:text-red-400">{err}</p>}
    </div>
  )
}

const DAYS = [
  { value: 5, ar: 'السبت', en: 'Saturday' },
  { value: 6, ar: 'الأحد', en: 'Sunday' },
  { value: 0, ar: 'الاثنين', en: 'Monday' },
  { value: 1, ar: 'الثلاثاء', en: 'Tuesday' },
  { value: 2, ar: 'الأربعاء', en: 'Wednesday' },
  { value: 3, ar: 'الخميس', en: 'Thursday' },
  { value: 4, ar: 'الجمعة', en: 'Friday' },
]

const T = {
  ar: {
    title: 'إعدادات الورشة',
    subtitle: 'مواعيد العمل لكل يوم ومدة الميعاد وعدد العربيات. أي تغيير هنا بيتطبق على صفحة الحجز ومواعيد الموقع فورًا.',
    days: 'مواعيد العمل',
    hours: 'ساعات العمل',
    open: 'من',
    close: 'إلى',
    off: 'إجازة',
    slot: 'مدة الميعاد',
    minutes: 'دقيقة',
    perSlot: 'أقصى عدد عربيات في نفس الميعاد',
    perDay: 'أقصى عدد عربيات في اليوم',
    save: 'حفظ الإعدادات',
    saving: 'جاري الحفظ...',
    saved: 'تم الحفظ، وصفحة الحجز بقت على الإعدادات الجديدة.',
    error: 'حصلت مشكلة، جرّب تاني',
    loadError: 'مش قادر أجيب الإعدادات، جرّب تحديث الصفحة.',
    note: 'اليوم اللي عليه إجازة مقفول في صفحة الحجز وفي مواعيد الموقع مع بعض.',
    slotNote: 'المواعيد اللي بتظهر للعميل بتتحسب من بداية العمل في كل يوم بالمدة دي.',
  },
  en: {
    title: 'Workshop settings',
    subtitle: 'Hours per day, slot length and capacity. Any change applies to the booking page and the public hours immediately.',
    days: 'Opening hours',
    hours: 'Opening hours',
    open: 'From',
    close: 'To',
    off: 'Day off',
    slot: 'Slot length',
    minutes: 'minutes',
    perSlot: 'Max cars per slot',
    perDay: 'Max cars per day',
    save: 'Save settings',
    saving: 'Saving...',
    saved: 'Saved. The booking page now uses the new settings.',
    error: 'Something went wrong, try again',
    loadError: 'Could not load settings, refresh the page.',
    note: 'A day marked as day off is closed for booking and on the public hours together.',
    slotNote: 'Slots shown to customers are generated from each day\'s opening time using this length.',
  },
}

export default function SettingsPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [form, setForm] = useState(null)
  const [state, setState] = useState('loading')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [errors, setErrors] = useState({})

  const load = useCallback(async () => {
    setState('loading')
    try {
      const { data } = await api.get('/admin/workshop/settings/')
      setForm(data)
      setState('ready')
    } catch {
      setState('error')
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const setHour = (day, patch) =>
    setForm((f) => ({ ...f, hours: f.hours.map((h) => (h.day === day ? { ...h, ...patch } : h)) }))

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
        hours: form.hours,
      })
      setForm(data)
      setMsg(L.saved)
    } catch (err) {
      const data = err?.response?.data
      setErrors(data && typeof data === 'object' ? data : {})
      setMsg(L.error)
    } finally {
      setSaving(false)
    }
  }

  if (state === 'loading') return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">...</p>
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
    <div className="max-w-3xl lg:max-w-none">
      <PublishCard />
      <AddonsCard />
      <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.subtitle}</p>

      <form onSubmit={save} className="mt-4 grid gap-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-black">{L.days}</h3>
          <div className="mt-3 grid gap-3">
            {DAYS.map((d) => {
              const h = form.hours.find((x) => x.day === d.value)
              return (
                <div key={d.value} className="rounded-xl border border-slate-200 p-3 lg:flex lg:items-center lg:gap-8 lg:py-2 dark:border-slate-800">
                  <div className="flex items-center justify-between gap-3 lg:w-56 lg:shrink-0">
                    <span className="text-sm font-bold">{d[isAr ? 'ar' : 'en']}</span>
                    <label className="flex items-center gap-1.5 text-sm">
                      <input type="checkbox" checked={h.closed} onChange={(e) => setHour(d.value, { closed: e.target.checked })} />
                      {L.off}
                    </label>
                  </div>
                  {!h.closed && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:mt-0 lg:flex lg:gap-8">
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-xs font-bold text-slate-500 dark:text-slate-400">{L.open}</span>
                        <TimeSelect value={h.open} isAr={isAr} label={`${d[isAr ? 'ar' : 'en']} ${L.open}`}
                          onChange={(v) => setHour(d.value, { open: v })} />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-8 text-xs font-bold text-slate-500 dark:text-slate-400">{L.close}</span>
                        <TimeSelect value={h.close} isAr={isAr} label={`${d[isAr ? 'ar' : 'en']} ${L.close}`}
                          onChange={(v) => setHour(d.value, { close: v })} />
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {fieldError('hours') && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{fieldError('hours')}</p>}
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{L.note}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.slot}</label>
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
            {fieldError('slot_minutes') && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{fieldError('slot_minutes')}</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.perSlot}</label>
            <input
              type="number"
              min="1"
              max="20"
              className={inputClass}
              value={form.max_per_slot}
              onChange={(e) => setForm({ ...form, max_per_slot: e.target.value })}
            />
            {fieldError('max_per_slot') && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{fieldError('max_per_slot')}</p>}
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.perDay}</label>
            <input
              type="number"
              min="1"
              max="60"
              className={inputClass}
              value={form.daily_capacity}
              onChange={(e) => setForm({ ...form, daily_capacity: e.target.value })}
            />
            {fieldError('daily_capacity') && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{fieldError('daily_capacity')}</p>}
          </div>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400">{L.slotNote}</p>

        {msg && (
          <p className={`text-sm font-semibold ${errors && Object.keys(errors).length ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {msg}
          </p>
        )}

        <FormActions>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
          >
            {saving ? L.saving : L.save}
          </button>
        </FormActions>
      </form>
    </div>
  )
}
