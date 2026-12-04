import { useEffect, useState } from 'react'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { clearSiteInfo } from '../utils/siteInfo'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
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

  if (state === 'loading') return <p className="mt-8 text-slate-500 dark:text-slate-400">جاري التحميل...</p>
  if (state === 'error') return <p className="mt-8 text-red-700 dark:text-red-400">مش قادرين نحمّل محتوى الموقع. جرّب تاني.</p>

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
        كل النصوص اللي العميل بيشوفها في الصفحة الرئيسية والفوتر بتتعدّل من هنا. العنوان والخريطة والتليفون والواتساب من تبويب «الموقع»، ومواعيد العمل من «الإعدادات»،
        والصور من «المعرض». الإنجليزي اختياري: لو سبته فاضي هيظهر العربي.
      </p>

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

      {error && <p className="text-sm font-bold text-red-700 dark:text-red-400">{error}</p>}
      <div className="sticky bottom-3 z-10 lg:bottom-0 lg:border-t lg:border-slate-200 lg:bg-white lg:py-3 dark:lg:border-slate-800 dark:lg:bg-slate-950">
        <button type="submit" disabled={saving}
          className="rounded-xl bg-amber-500 px-8 py-3 font-black text-slate-950 shadow-lg hover:bg-amber-600 disabled:opacity-60">
          {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
        </button>
      </div>
    </form>
  )
}
