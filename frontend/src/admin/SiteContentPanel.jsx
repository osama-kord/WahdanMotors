import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { clearSiteInfo } from '../utils/siteInfo'
import FormActions from '../components/FormActions'
import { prepareImage } from '../utils/imageUpload'
import scanImg from '../assets/center/scan-640.webp'
import { OIL_PHOTOS } from '../components/oilPhotos'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const cardClass =
  'rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900'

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
    onChange((rows) => rows.map((row, idx) => (idx === i ? { ...row, [key]: value } : row)))
  const blank = Object.fromEntries(fields.map((f) => [f.key, '']))
  return (
    <div className={cardClass}>
      <h3 className="font-extrabold">{title}</h3>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      <div className="mt-4 grid gap-4">
        {items.map((row, i) => (
          <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700 bg-white dark:bg-slate-900">
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.map((f) => {
                const common = {
                  className: inputClass,
                  dir: f.dir || (f.key.endsWith('en') ? 'ltr' : 'rtl'),
                  value: row[f.key] || '',
                  placeholder: f.placeholder,
                  onChange: (e) => update(i, f.key, e.target.value),
                }
                return (
                  <div key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
                    <Field label={f.label} hint={f.hint}>
                      {f.type === 'textarea' && <textarea rows={3} {...common} />}
                      {f.type === 'select' && (
                        <select {...common}>
                          {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      )}
                      {f.type === 'oilImage' && <OilImage value={row[f.key]} onChange={(v) => update(i, f.key, v)} />}
                      {!f.type && <input inputMode={f.inputMode} maxLength={f.maxLength} {...common} />}
                    </Field>
                  </div>
                )
              })}
            </div>
            <button
              type="button"
              onClick={() => onChange((rows) => rows.filter((_, idx) => idx !== i))}
              className="mt-1 py-2 text-xs font-bold text-red-600 hover:underline"
            >
              {t('siteContent.removeItem')}
            </button>
          </div>
        ))}
      </div>
      {items.length < max && (
        <button
          type="button"
          onClick={() => onChange((rows) => [...rows, { ...blank }])}
          className="mt-3 rounded-lg border border-signal-400 px-3 py-1.5 text-sm font-bold text-signal-700 hover:bg-signal-50 dark:text-signal-300 dark:hover:bg-slate-800"
        >
          + {addLabel}
        </button>
      )}
    </div>
  )
}

// صورة قسم الفحص: بترتفع لوحدها أول ما تختارها (مش مع زرار الحفظ)
function SpotlightImage({ value, onSaved, isAr }) {
  const [busy, setBusy] = useState(false)
  const pickFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('image', await prepareImage(file))
      const res = await api.post('/admin/site-content/spotlight-image/', fd)
      onSaved(res.data.spotlight_image)
      clearSiteInfo()
      showToast(isAr ? 'اتغيرت صورة قسم الفحص' : 'Inspection photo updated')
    } catch (err) {
      const first = Object.values(err?.response?.data || {}).flat()[0]
      showToast(typeof first === 'string' ? first : (isAr ? 'مش قادرين نرفع الصورة' : 'Could not upload the photo'), 'error')
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await api.delete('/admin/site-content/spotlight-image/')
      onSaved(null)
      clearSiteInfo()
    } catch {
      showToast(isAr ? 'مش قادرين نشيل الصورة' : 'Could not remove the photo', 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <img src={value || scanImg} alt="" className="aspect-[4/3] w-40 rounded-lg object-cover" />
      <div className="grid gap-2 text-sm">
        <p className="text-slate-600 dark:text-slate-300">
          {value
            ? (isAr ? 'دي صورة من المركز ظاهرة جنب قسم الفحص.' : 'This photo from the center shows next to the inspection section.')
            : (isAr ? 'دلوقتي ظاهرة صور الفني بجهاز كشف الأعطال. لو رفعت صورة هنا هتظهر مكانهم.' : 'The photos of the technician with the scanner are showing now. A photo you upload here replaces them.')}
        </p>
        <div className="flex flex-wrap gap-2">
          <label className={`inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-signal-400 px-3 font-bold text-signal-700 hover:bg-signal-50 dark:text-signal-300 dark:hover:bg-slate-800 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
            {busy ? (isAr ? 'جاري الرفع...' : 'Uploading...') : value ? (isAr ? 'تغيير الصورة' : 'Change photo') : (isAr ? 'رفع صورة' : 'Upload photo')}
            <input type="file" accept="image/*" className="sr-only" onChange={pickFile} disabled={busy} />
          </label>
          {value && (
            <button type="button" onClick={remove} disabled={busy} className="min-h-10 px-2 font-bold text-red-600 hover:underline disabled:opacity-60">
              {isAr ? 'رجّع صور الفني' : 'Back to the technician photos'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// صورة زيت: بترتفع أول ما تختارها، وبتظهر في الموقع بعد الحفظ
function OilImage({ value, onChange }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [busy, setBusy] = useState(false)
  const src = OIL_PHOTOS[value]?.small || value
  const pickFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      const fd = new FormData()
      fd.append('image', await prepareImage(file))
      onChange((await api.post('/admin/site-content/oil-image/', fd)).data.image)
    } catch (err) {
      const first = Object.values(err?.response?.data || {}).flat()[0]
      showToast(typeof first === 'string' ? first : (isAr ? 'مش قادرين نرفع الصورة' : 'Could not upload the photo'), 'error')
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="flex items-center gap-3">
      {src && <img src={src} alt="" className="aspect-video w-32 rounded-lg object-cover" />}
      <span className={`inline-flex min-h-10 cursor-pointer items-center rounded-lg border border-signal-400 px-3 text-sm font-bold text-signal-700 hover:bg-signal-50 dark:text-signal-300 dark:hover:bg-slate-800 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
        {busy ? (isAr ? 'جاري الرفع...' : 'Uploading...') : value ? (isAr ? 'تغيير الصورة' : 'Change photo') : (isAr ? 'رفع صورة' : 'Upload photo')}
        <input type="file" accept="image/*" className="sr-only" onChange={pickFile} disabled={busy} />
      </span>
    </span>
  )
}

export default function SiteContentPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')
  const [saving, setSaving] = useState(false)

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

  // fn بتاخد القايمة الحالية، فرفع صورة بيخلص متأخر مبيمسحش تعديل تاني
  const setList = (key) => (fn) => setData((d) => ({ ...d, [key]: fn(d[key] || []) }))

  const PAIR = [
    { key: 'ar', label: t('siteContent.lang.ar') },
    { key: 'en', label: t('siteContent.lang.en') },
  ]

  const save = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      // eslint-disable-next-line no-unused-vars
      const { updated_at, spotlight_image, ...payload } = data
      const res = await api.patch('/admin/site-content/', payload)
      setData(res.data)
      clearSiteInfo()
      showToast(t('siteContent.saved'))
    } catch (err) {
      const body = err?.response?.data
      const first = body && typeof body === 'object' ? Object.values(body).flat()[0] : null
      showToast(typeof first === 'string' ? first : t('siteContent.saveError'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-6 grid gap-6">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t('siteContent.intro')}</p>

      <div className={cardClass}>
        <h3 className="font-extrabold">{t('siteContent.section.hero')}</h3>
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
        fields={PAIR} items={data.trust_items} onChange={setList('trust_items')} />
      <ListEditor title={t('siteContent.section.strip')} max={4} addLabel={t('siteContent.add.item')}
        fields={PAIR} items={data.strip_items} onChange={setList('strip_items')} />
      <ListEditor title={t('siteContent.section.why')} max={6} addLabel={t('siteContent.add.card')}
        fields={[
          { key: 'title_ar', label: label('cardTitle', 'ar') }, { key: 'title_en', label: label('cardTitle', 'en') },
          { key: 'desc_ar', label: label('cardDesc', 'ar') }, { key: 'desc_en', label: label('cardDesc', 'en') },
        ]}
        items={data.why_cards} onChange={setList('why_cards')} />
      <ListEditor title={t('siteContent.section.steps')} max={6} addLabel={t('siteContent.add.step')}
        fields={PAIR} items={data.steps} onChange={setList('steps')} />

      <div className={cardClass}>
        <h3 className="font-extrabold">{t('siteContent.section.spotlight')}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('spotlight_title_ar', label('title', 'ar'))}
          {text('spotlight_title_en', label('title', 'en'))}
          {text('spotlight_text_ar', label('desc', 'ar'))}
          {text('spotlight_text_en', label('desc', 'en'))}
        </div>
        <SpotlightImage isAr={isAr} value={data.spotlight_image} onSaved={(v) => setData((d) => ({ ...d, spotlight_image: v }))} />
      </div>
      <ListEditor title={t('siteContent.section.bullets')} max={6} addLabel={t('siteContent.add.point')}
        fields={PAIR} items={data.spotlight_bullets} onChange={setList('spotlight_bullets')} />

      <div className={cardClass}>
        <h3 className="font-extrabold">{isAr ? 'قسم الزيوت: العنوان والكلام' : 'Oils section: title and text'}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('oils_title_ar', label('title', 'ar'))}
          {text('oils_title_en', label('title', 'en'))}
          {text('oils_text_ar', label('desc', 'ar'))}
          {text('oils_text_en', label('desc', 'en'))}
        </div>
      </div>
      <ListEditor
        title={isAr ? 'الزيوت والسوائل' : 'Oils and fluids'}
        hint={isAr ? 'اكتب اسم الزيت ونوعه زي ما هو على العبوة. لو مسحت كل الزيوت القسم هيختفي من الرئيسية.' : 'Write the name and grade as they are on the bottle. Remove them all to hide the section.'}
        max={12} addLabel={isAr ? 'إضافة زيت' : 'Add an oil'}
        fields={[
          { key: 'image', label: isAr ? 'الصورة' : 'Photo', type: 'oilImage', wide: true },
          { key: 'name', label: isAr ? 'اسم المنتج' : 'Product name', dir: 'ltr', placeholder: 'Hyundai XTeer ATF' },
          { key: 'specs', label: isAr ? 'الدرجة أو الأنواع (اختياري)' : 'Grade or types (optional)', dir: 'ltr', placeholder: 'SP4 HP' },
          { key: 'type_ar', label: isAr ? 'النوع (عربي)' : 'Type (Arabic)', placeholder: 'زيت فتيس أوتوماتيك' },
          { key: 'type_en', label: isAr ? 'النوع (English اختياري)' : 'Type (English, optional)', placeholder: 'Automatic transmission fluid' },
        ]}
        items={data.oils || []} onChange={setList('oils')} />

      <div className="border-t border-slate-200 pt-6 dark:border-slate-800">
        <h3 className="text-lg font-extrabold">{isAr ? 'أقسام بتظهر لما تملاها' : 'Sections that appear once filled in'}</h3>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isAr
            ? 'كل قسم من دول مستخبي من الرئيسية لحد ما تضيف فيه حاجة. اكتب أرقام وآراء حقيقية بس: العميل ممكن يتأكد منها.'
            : 'Each of these stays hidden on the home page until you add something. Use real numbers and reviews only: customers can check them.'}
        </p>
      </div>

      <ListEditor
        title={isAr ? 'الأرقام (بتعدّ قدام العميل)' : 'Numbers (count up on screen)'}
        hint={isAr ? 'سنين الخبرة بتظهر لوحدها محسوبة من سنة 1976، فمتضيفهاش هنا. ضيف أرقام زي عدد العملاء أو تقييم جوجل. لحد 4 أرقام.' : 'Years of experience already show, counted from 1976, so leave them out. Add numbers like customers served or your Google rating. Up to 4.'}
        max={4} addLabel={isAr ? 'إضافة رقم' : 'Add a number'}
        fields={[
          { key: 'value', label: isAr ? 'الرقم' : 'Number', dir: 'ltr', inputMode: 'decimal', placeholder: '4.8' },
          { key: 'suffix', label: isAr ? 'علامة جنب الرقم (اختياري)' : 'Sign next to it (optional)', dir: 'ltr', maxLength: 4, placeholder: '+' },
          { key: 'label_ar', label: isAr ? 'الوصف (عربي)' : 'Label (Arabic)', placeholder: 'تقييم جوجل' },
          { key: 'label_en', label: isAr ? 'الوصف (English اختياري)' : 'Label (English, optional)', placeholder: 'Google rating' },
        ]}
        items={data.stats || []} onChange={setList('stats')} />

      <ListEditor
        title={isAr ? 'آراء العملاء' : 'Customer reviews'}
        hint={isAr ? 'انقلها من تقييمات جوجل أو رسايل العملاء، باسم العميل زي ما كتبه.' : 'Copy them from Google reviews or customer messages, with the name as they wrote it.'}
        max={12} addLabel={isAr ? 'إضافة رأي' : 'Add a review'}
        fields={[
          { key: 'name', label: isAr ? 'اسم العميل' : 'Customer name' },
          { key: 'car', label: isAr ? 'العربية (اختياري)' : 'Car (optional)', placeholder: isAr ? 'هيونداي إلنترا' : 'Hyundai Elantra' },
          { key: 'rating', label: isAr ? 'التقييم' : 'Rating', type: 'select', dir: 'ltr',
            options: [['', isAr ? 'من غير نجوم' : 'No stars'], ['5', '★★★★★'], ['4', '★★★★'], ['3', '★★★'], ['2', '★★'], ['1', '★']] },
          { key: 'text_ar', label: isAr ? 'الرأي (عربي)' : 'Review (Arabic)', type: 'textarea', wide: true },
          { key: 'text_en', label: isAr ? 'الرأي (English اختياري)' : 'Review (English, optional)', type: 'textarea', wide: true },
        ]}
        items={data.testimonials || []} onChange={setList('testimonials')} />

      <div className={cardClass}>
        <h3 className="font-extrabold">{isAr ? 'لينك تقييماتكم على جوجل' : 'Your Google reviews link'}</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {isAr
            ? 'افتح المركز على خرائط جوجل ← «مشاركة» ← انسخ اللينك. هيظهر زرار «شوف تقييماتنا على جوجل» جنب آراء العملاء.'
            : 'Open the center on Google Maps → Share → copy the link. A "See our Google reviews" button shows next to the reviews.'}
        </p>
        <input className={`${inputClass} mt-3`} dir="ltr" placeholder="https://maps.app.goo.gl/..." value={data.reviews_url || ''} onChange={set('reviews_url')} />
      </div>

      <ListEditor
        title={isAr ? 'الماركات اللي بتشتغلوا عليها' : 'Car makes you service'}
        hint={isAr ? 'بتظهر في شريط بيتحرك. اكتب اسم الماركة بس.' : 'Shown in a moving strip. Just the make name.'}
        max={24} addLabel={isAr ? 'إضافة ماركة' : 'Add a make'}
        fields={[{ key: 'name', label: isAr ? 'الماركة' : 'Make', dir: 'auto', placeholder: isAr ? 'تويوتا' : 'Toyota' }]}
        items={data.brands || []} onChange={setList('brands')} />

      <ListEditor
        title={isAr ? 'الأسئلة الشائعة' : 'Frequently asked questions'}
        hint={isAr ? 'الأسئلة اللي العملاء بيسألوها كتير على التليفون، زي الضمان ووقت الصيانة.' : 'What customers often ask on the phone, like warranty and how long a service takes.'}
        max={10} addLabel={isAr ? 'إضافة سؤال' : 'Add a question'}
        fields={[
          { key: 'q_ar', label: isAr ? 'السؤال (عربي)' : 'Question (Arabic)', wide: true },
          { key: 'a_ar', label: isAr ? 'الإجابة (عربي)' : 'Answer (Arabic)', type: 'textarea', wide: true },
          { key: 'q_en', label: isAr ? 'السؤال (English اختياري)' : 'Question (English, optional)', wide: true },
          { key: 'a_en', label: isAr ? 'الإجابة (English اختياري)' : 'Answer (English, optional)', type: 'textarea', wide: true },
        ]}
        items={data.faqs || []} onChange={setList('faqs')} />

      <div className={cardClass}>
        <h3 className="font-extrabold">{t('siteContent.section.footer')}</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {text('footer_text_ar', label('footer', 'ar'))}
          {text('footer_text_en', label('footer', 'en'))}
        </div>
      </div>

      <FormActions>
        <button type="submit" disabled={saving}
          className="rounded-lg bg-signal-500 px-8 py-3 font-extrabold text-white shadow-lg hover:bg-signal-600 disabled:opacity-60">
          {saving ? t('siteContent.saving') : t('siteContent.save')}
        </button>
      </FormActions>
    </form>
  )
}
