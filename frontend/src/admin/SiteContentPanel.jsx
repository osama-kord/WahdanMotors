import { useEffect, useState } from 'react'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { clearSiteInfo } from '../utils/siteInfo'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'

const DAYS = [
  [5, 'السبت'], [6, 'الأحد'], [0, 'الاثنين'], [1, 'الثلاثاء'], [2, 'الأربعاء'], [3, 'الخميس'], [4, 'الجمعة'],
]

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  )
}

// قايمة عناصر بسيطة: عربي + إنجليزي (الإنجليزي اختياري)
function ListEditor({ title, hint, items, onChange, fields, max, addLabel }) {
  const update = (i, key, value) =>
    onChange(items.map((row, idx) => (idx === i ? { ...row, [key]: value } : row)))
  const blank = Object.fromEntries(fields.map((f) => [f.key, '']))
  return (
    <div className={cardClass}>
      <h3 className="font-black">{title}</h3>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className="mt-4 grid gap-4">
        {items.map((row, i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((f) => (
                <Field key={f.key} label={f.label}>
                  <input
                    className={inputClass}
                    dir={f.key.endsWith('en') ? 'ltr' : 'rtl'}
                    value={row[f.key] || ''}
                    onChange={(e) => update(i, f.key, e.target.value)}
                  />
                </Field>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, idx) => idx !== i))}
              className="mt-2 text-xs font-bold text-red-600 hover:underline"
            >
              حذف العنصر
            </button>
          </div>
        ))}
      </div>
      {items.length < max && (
        <button
          type="button"
          onClick={() => onChange([...items, { ...blank }])}
          className="mt-3 rounded-lg border border-amber-400 px-3 py-1.5 text-sm font-bold text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-slate-800"
        >
          + {addLabel}
        </button>
      )}
    </div>
  )
}

const PAIR = [
  { key: 'ar', label: 'بالعربي' },
  { key: 'en', label: 'English (اختياري)' },
]

export default function SiteContentPanel() {
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get('/admin/site-content/')
      .then((res) => {
        setData(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  if (state === 'loading') return <p className="mt-8 text-slate-500">جاري التحميل...</p>
  if (state === 'error') return <p className="mt-8 text-red-500">مش قادرين نحمّل محتوى الموقع. جرّب تاني.</p>

  const set = (key) => (e) => setData({ ...data, [key]: e.target.value })
  const text = (key, label, props = {}) => (
    <Field label={label} hint={props.hint}>
      <input
        className={inputClass}
        dir={key.endsWith('_en') || props.ltr ? 'ltr' : 'rtl'}
        value={data[key] || ''}
        onChange={set(key)}
        placeholder={props.placeholder}
      />
    </Field>
  )
  const setHour = (day, patch) =>
    setData({ ...data, hours: data.hours.map((h) => (h.day === day ? { ...h, ...patch } : h)) })

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { updated_at, ...payload } = data
      const res = await api.patch('/admin/site-content/', payload)
      setData(res.data)
      clearSiteInfo()
      showToast('تم حفظ محتوى الموقع')
    } catch (err) {
      const body = err?.response?.data
      const first = body && typeof body === 'object' ? Object.values(body).flat()[0] : null
      setError(typeof first === 'string' ? first : 'مش قادرين نحفظ. راجع الحقول وجرّب تاني.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-6 grid gap-6">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        كل النصوص اللي العميل بيشوفها في الصفحة الرئيسية والفوتر بتتعدّل من هنا. العنوان والخريطة من تبويب «الموقع»،
        والصور من «المعرض». الإنجليزي اختياري: لو سبته فاضي هيظهر العربي.
      </p>

      <div className={cardClass}>
        <h3 className="font-black">أرقام التواصل</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('phone', 'رقم التليفون العام', { ltr: true, placeholder: '01012345678' })}
          {text('whatsapp', 'رقم الواتساب', { ltr: true, placeholder: '01012345678', hint: 'لو فاضي هنستخدم رقم التليفون' })}
        </div>
      </div>

      <div className={cardClass}>
        <h3 className="font-black">مواعيد العمل اللي بتظهر للعميل</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          دي المواعيد المكتوبة في الموقع. مواعيد الحجز نفسها بتتظبط من «الإعدادات».
        </p>
        <div className="mt-4 grid gap-2">
          {DAYS.map(([day, name]) => {
            const h = data.hours.find((x) => x.day === day)
            return (
              <div key={day} className="flex flex-wrap items-center gap-3">
                <span className="w-20 text-sm font-bold">{name}</span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" checked={h.closed} onChange={(e) => setHour(day, { closed: e.target.checked })} />
                  إجازة
                </label>
                {!h.closed && (
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <input type="time" dir="ltr" className={`${inputClass} !w-32`} value={h.open}
                      onChange={(e) => setHour(day, { open: e.target.value })} aria-label={`${name} من`} />
                    <span className="text-sm text-slate-500">إلى</span>
                    <input type="time" dir="ltr" className={`${inputClass} !w-32`} value={h.close}
                      onChange={(e) => setHour(day, { close: e.target.value })} aria-label={`${name} إلى`} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className={cardClass}>
        <h3 className="font-black">أول الصفحة الرئيسية</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('hero_badge_ar', 'الشارة الصغيرة (عربي)')}
          {text('hero_badge_en', 'الشارة الصغيرة (English)')}
          {text('hero_title_ar', 'العنوان الرئيسي (عربي)')}
          {text('hero_title_en', 'العنوان الرئيسي (English)')}
          {text('hero_highlight_ar', 'كلمات ملوّنة في آخر العنوان (عربي)')}
          {text('hero_highlight_en', 'كلمات ملوّنة (English)')}
          {text('hero_subtitle_ar', 'العنوان الفرعي (عربي)')}
          {text('hero_subtitle_en', 'العنوان الفرعي (English)')}
        </div>
      </div>

      <ListEditor title="نقاط الثقة تحت الأزرار" hint="اكتب بس اللي بتقدمه فعلًا." max={6} addLabel="إضافة نقطة"
        fields={PAIR} items={data.trust_items} onChange={(v) => setData({ ...data, trust_items: v })} />
      <ListEditor title="الشريط تحت أول الصفحة" max={4} addLabel="إضافة عنصر"
        fields={PAIR} items={data.strip_items} onChange={(v) => setData({ ...data, strip_items: v })} />
      <ListEditor title="كروت «ليه تختارنا»" max={6} addLabel="إضافة كارت"
        fields={[
          { key: 'title_ar', label: 'العنوان (عربي)' }, { key: 'title_en', label: 'Title (English)' },
          { key: 'desc_ar', label: 'الوصف (عربي)' }, { key: 'desc_en', label: 'Description (English)' },
        ]}
        items={data.why_cards} onChange={(v) => setData({ ...data, why_cards: v })} />
      <ListEditor title="خطوات الخدمة" max={6} addLabel="إضافة خطوة"
        fields={PAIR} items={data.steps} onChange={(v) => setData({ ...data, steps: v })} />

      <div className={cardClass}>
        <h3 className="font-black">قسم الفحص (جنب الصورة)</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('spotlight_title_ar', 'العنوان (عربي)')}
          {text('spotlight_title_en', 'Title (English)')}
          {text('spotlight_text_ar', 'الوصف (عربي)')}
          {text('spotlight_text_en', 'Description (English)')}
        </div>
      </div>
      <ListEditor title="نقاط قسم الفحص" max={6} addLabel="إضافة نقطة"
        fields={PAIR} items={data.spotlight_bullets} onChange={(v) => setData({ ...data, spotlight_bullets: v })} />

      <div className={cardClass}>
        <h3 className="font-black">نص الفوتر</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('footer_text_ar', 'النص (عربي)')}
          {text('footer_text_en', 'Text (English)')}
        </div>
      </div>

      {error && <p className="text-sm font-bold text-red-500">{error}</p>}
      <div className="sticky bottom-3 z-10">
        <button type="submit" disabled={saving}
          className="rounded-xl bg-amber-500 px-8 py-3 font-black text-white shadow-lg hover:bg-amber-600 disabled:opacity-60">
          {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
        </button>
      </div>
    </form>
  )
}
