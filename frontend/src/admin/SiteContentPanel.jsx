import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const { t } = useTranslation()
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
              {t('siteContent.removeItem')}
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

export default function SiteContentPanel() {
  const { t } = useTranslation()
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

  // اسم الحقل بلغة الواجهة: «العنوان (عربي)» / «Title (English)»
  const label = (key, lang) => `${t(`siteContent.field.${key}`)} (${t(`siteContent.lang.${lang}`)})`

  if (state === 'loading') return <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>
  if (state === 'error') return <p className="mt-8 text-red-700 dark:text-red-400">{t('siteContent.loadError')}</p>

  const set = (key) => (e) => setData({ ...data, [key]: e.target.value })
  const text = (key, labelText) => (
    <Field label={labelText}>
      <input
        className={inputClass}
        dir={key.endsWith('_en') ? 'ltr' : 'rtl'}
        value={data[key] || ''}
        onChange={set(key)}
      />
    </Field>
  )

  const PAIR = [
    { key: 'ar', label: t('siteContent.lang.ar') },
    { key: 'en', label: t('siteContent.lang.en') },
  ]

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const { updated_at, ...payload } = data
      const res = await api.patch('/admin/site-content/', payload)
      setData(res.data)
      clearSiteInfo()
      showToast(t('siteContent.saved'))
    } catch (err) {
      const body = err?.response?.data
      const first = body && typeof body === 'object' ? Object.values(body).flat()[0] : null
      setError(typeof first === 'string' ? first : t('siteContent.saveError'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-6 grid gap-6">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t('siteContent.intro')}</p>

      <div className={cardClass}>
        <h3 className="font-black">{t('siteContent.section.hero')}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('hero_badge_ar', label('badge', 'ar'))}
          {text('hero_badge_en', label('badge', 'en'))}
          {text('hero_title_ar', label('title', 'ar'))}
          {text('hero_title_en', label('title', 'en'))}
          {text('hero_highlight_ar', label('highlight', 'ar'))}
          {text('hero_highlight_en', label('highlight', 'en'))}
          {text('hero_subtitle_ar', label('subtitle', 'ar'))}
          {text('hero_subtitle_en', label('subtitle', 'en'))}
        </div>
      </div>

      <ListEditor title={t('siteContent.section.trust')} hint={t('siteContent.hint.trust')} max={6}
        addLabel={t('siteContent.add.point')}
        fields={PAIR} items={data.trust_items} onChange={(v) => setData({ ...data, trust_items: v })} />
      <ListEditor title={t('siteContent.section.strip')} max={4} addLabel={t('siteContent.add.item')}
        fields={PAIR} items={data.strip_items} onChange={(v) => setData({ ...data, strip_items: v })} />
      <ListEditor title={t('siteContent.section.why')} max={6} addLabel={t('siteContent.add.card')}
        fields={[
          { key: 'title_ar', label: label('cardTitle', 'ar') }, { key: 'title_en', label: label('cardTitle', 'en') },
          { key: 'desc_ar', label: label('cardDesc', 'ar') }, { key: 'desc_en', label: label('cardDesc', 'en') },
        ]}
        items={data.why_cards} onChange={(v) => setData({ ...data, why_cards: v })} />
      <ListEditor title={t('siteContent.section.steps')} max={6} addLabel={t('siteContent.add.step')}
        fields={PAIR} items={data.steps} onChange={(v) => setData({ ...data, steps: v })} />

      <div className={cardClass}>
        <h3 className="font-black">{t('siteContent.section.spotlight')}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('spotlight_title_ar', label('title', 'ar'))}
          {text('spotlight_title_en', label('title', 'en'))}
          {text('spotlight_text_ar', label('desc', 'ar'))}
          {text('spotlight_text_en', label('desc', 'en'))}
        </div>
      </div>
      <ListEditor title={t('siteContent.section.bullets')} max={6} addLabel={t('siteContent.add.point')}
        fields={PAIR} items={data.spotlight_bullets} onChange={(v) => setData({ ...data, spotlight_bullets: v })} />

      <div className={cardClass}>
        <h3 className="font-black">{t('siteContent.section.footer')}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('footer_text_ar', label('footer', 'ar'))}
          {text('footer_text_en', label('footer', 'en'))}
        </div>
      </div>

      {error && <p className="text-sm font-bold text-red-700 dark:text-red-400">{error}</p>}
      <div className="sticky bottom-3 z-10 lg:bottom-0 lg:border-t lg:border-slate-200 lg:bg-white lg:py-3 dark:lg:border-slate-800 dark:lg:bg-slate-950">
        <button type="submit" disabled={saving}
          className="rounded-xl bg-amber-500 px-8 py-3 font-black text-slate-950 shadow-lg hover:bg-amber-600 disabled:opacity-60">
          {saving ? t('siteContent.saving') : t('siteContent.save')}
        </button>
      </div>
    </form>
  )
}
