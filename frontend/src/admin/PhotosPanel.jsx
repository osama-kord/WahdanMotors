import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { appendImage, prepareImage } from '../utils/imageUpload'
import { uploadGalleryPhotos } from '../utils/galleryUpload'
import { clearSiteInfo } from '../utils/siteInfo'
import { HIDDEN } from '../utils/siteImages'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import { OIL_PHOTOS } from '../components/oilPhotos'
import heroImg from '../assets/center/front-960.webp'
import scanImg from '../assets/center/scan-side-640.webp'
import logoImg from '../assets/logo.webp'
import logoDarkImg from '../assets/logo-on-dark.webp'

// كل صور الموقع في صفحة واحدة، مترتبة زي ما العميل بيشوفها. أي تغيير بيظهر في الموقع على طول.

const btn = 'inline-flex min-h-10 items-center justify-center rounded-lg px-3 text-sm font-bold'
const primary = `${btn} cursor-pointer bg-signal-500 text-white hover:bg-signal-600`
const secondary = `${btn} border border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800`
const danger = `${btn} text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40`

// زرار اختيار ملف. onFiles بتاخد مصفوفة ملفات
function PickButton({ onFiles, multiple = false, label, children }) {
  return (
    <label className={`${primary} focus-within:ring-2 focus-within:ring-plate-500 focus-within:ring-offset-2`}>
      {children}
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        aria-label={label}
        className="sr-only"
        onChange={(e) => {
          const files = [...(e.target.files || [])]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </label>
  )
}

function Section({ title, hint, action, children }) {
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-extrabold">{title}</h2>
          {hint && <p className="mt-1 max-w-[65ch] text-sm text-slate-600 dark:text-slate-400">{hint}</p>}
        </div>
        {action}
      </div>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{children}</ul>
    </section>
  )
}

function PhotoCard({ title, note, src, busy, emptyText, fit = 'cover', dark = false, children }) {
  const { i18n } = useTranslation()
  return (
    <li className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" aria-busy={busy}>
      <div className={`relative aspect-[16/10] ${dark ? 'bg-slate-900' : fit === 'contain' ? 'bg-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
        {src
          ? <img src={src} alt="" loading="lazy" decoding="async" className={`absolute inset-0 h-full w-full ${fit === 'contain' ? 'object-contain p-5' : 'object-cover'}`} />
          : <p className="grid h-full place-items-center px-4 text-center text-sm text-slate-600 dark:text-slate-300">{emptyText}</p>}
        {busy && (
          <p role="status" className="absolute inset-0 grid place-items-center bg-slate-950/60 text-sm font-bold text-white">
            {i18n.language === 'ar' ? 'لحظة واحدة...' : 'Working...'}
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex-1">
          <h3 className="font-bold" dir="auto">{title}</h3>
          {note && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{note}</p>}
        </div>
        <div className={`flex flex-wrap items-center gap-2 ${busy ? 'pointer-events-none opacity-50' : ''}`}>{children}</div>
      </div>
    </li>
  )
}

const SLOTS = [
  { key: 'hero', fallback: heroImg, hideable: true,
    ar: ['الصورة الكبيرة في أول الرئيسية', 'أول حاجة العميل بيشوفها. الأحسن صورة بالعرض.'],
    en: ['Main photo at the top of the home page', 'The first thing customers see. A wide photo works best.'] },
  { key: 'spotlight', fallback: scanImg, hideable: true,
    ar: ['صورة قسم الفحص', 'جنب «فحص واضح قبل أي شغل» في الرئيسية.'],
    en: ['Inspection section photo', 'Next to the inspection text on the home page.'] },
  { key: 'logo', fallback: logoImg, fit: 'contain', prepare: { maxSide: 900, keepAlpha: true },
    ar: ['اللوجو', 'فوق في كل الصفحات. الأحسن PNG بخلفية شفافة ومن غير فراغ حواليه.'],
    en: ['Logo', 'At the top of every page. Best as a transparent PNG with no empty space around it.'] },
  { key: 'logo_dark', fallback: logoDarkImg, fit: 'contain', dark: true, prepare: { maxSide: 900, keepAlpha: true },
    ar: ['اللوجو على خلفية غامقة', 'تحت في آخر الموقع وفي الوضع الليلي. لو رفعت لوجو جديد من غيرها، اللوجو الجديد بيظهر هنا كمان.'],
    en: ['Logo on dark backgrounds', 'In the footer and dark mode. If you upload a new logo without this one, the new logo is used here too.'] },
  { key: 'share', fallback: '/og-image.jpg', prepare: { crop: [1200, 630], type: 'image/jpeg' },
    ar: ['صورة اللينك على واتساب وفيسبوك', 'بتظهر لما حد يبعت لينك الموقع، وبتتقص لوحدها. واتساب ممكن يفضل عارض القديمة كام يوم.'],
    en: ['Link preview on WhatsApp and Facebook', 'Shown when someone shares the site link, cropped automatically. WhatsApp may keep the old one for a few days.'] },
  { key: 'icon', fallback: '/icon-192.png', fit: 'contain', prepare: { crop: [512, 512], type: 'image/png' },
    ar: ['أيقونة الموقع', 'الصورة الصغيرة جنب اسم الموقع في المتصفح. ارفع صورة مربعة.'],
    en: ['Site icon', 'The small picture next to the site name in the browser. Upload a square one.'] },
]

export default function PhotosPanel({ onNavigate }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const tr = (ar, en) => (isAr ? ar : en)
  const [state, setState] = useState('loading')
  const [content, setContent] = useState(null)
  const [offers, setOffers] = useState([])
  const [gallery, setGallery] = useState([])
  const [adding, setAdding] = useState('') // «2 / 5» وقت رفع صور للمعرض
  const [busy, setBusy] = useState({}) // مفتاح الكارت ← شغال

  const load = useCallback(
    () =>
      Promise.all([api.get('/admin/site-content/'), api.get('/admin/offers/'), api.get('/admin/gallery/')])
        .then(([c, o, g]) => {
          setContent(c.data)
          setOffers(o.data)
          setGallery(g.data.filter((x) => x.kind === 'photo'))
          setState('ready')
        })
        .catch(() => setState('error')),
    [],
  )
  useEffect(() => { load() }, [load])

  // بيشغّل عملية على كارت واحد: علامة انتظار، ورسالة نجاح أو سبب الفشل
  const run = async (key, work, done) => {
    setBusy((b) => ({ ...b, [key]: true }))
    try {
      await work()
      clearSiteInfo()
      showToast(done)
    } catch (err) {
      showToast(apiErrorMessage(err, tr('مش قادرين نحفظ التغيير، جرّب تاني', 'Could not save the change, try again')), 'error')
    } finally {
      setBusy((b) => ({ ...b, [key]: false }))
    }
  }
  const changed = tr('الصورة اتغيرت في الموقع', 'Photo changed on the site')

  if (state === 'loading') return <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>
  if (state === 'error')
    return (
      <div className="mt-8">
        <p className="text-red-700 dark:text-red-400">{t('admin.error')}</p>
        <button type="button" onClick={load} className={`${secondary} mt-3`}>{t('admin.retry')}</button>
      </div>
    )

  // ── الصور الثابتة ──
  const setImages = (res) => setContent((c) => ({ ...c, images: res.data.images }))
  const uploadSlot = (slot, file) => run(slot.key, async () => {
    const fd = new FormData()
    fd.append('image', await prepareImage(file, slot.prepare))
    setImages(await api.post(`/admin/site-images/${slot.key}/`, fd))
  }, changed)
  const resetSlot = async (slot) => {
    if (content.images[slot.key] !== HIDDEN
      && !await askConfirm(tr('الصورة اللي رفعتها هتتمسح وترجع الصورة الأصلية.', 'The photo you uploaded is deleted and the original comes back.'),
        { title: tr('ترجّع الصورة الأصلية؟', 'Restore the original photo?'), confirmLabel: tr('رجّع الأصلية', 'Restore original') })) return
    run(slot.key, async () => setImages(await api.delete(`/admin/site-images/${slot.key}/`)), tr('رجعت الصورة الأصلية', 'Original photo restored'))
  }
  const hideSlot = async (slot) => {
    if (!await askConfirm(tr('المكان ده هيبقى من غير صورة في الموقع. تقدر ترفع صورة أو ترجّع الأصلية في أي وقت.', 'This place will have no photo on the site. You can upload one or restore the original any time.'),
      { title: tr('حذف الصورة من الموقع؟', 'Delete this photo from the site?'), confirmLabel: tr('حذف الصورة', 'Delete photo'), tone: 'danger' })) return
    run(slot.key, async () => setImages(await api.post(`/admin/site-images/${slot.key}/hide/`)), tr('الصورة اتشالت من الموقع', 'Photo removed from the site'))
  }

  // ── الزيوت: القايمة كلها بتتحفظ مع بعض، فبنجيب آخر نسخة الأول ──
  const saveOils = async (oil, change) => {
    const { data } = await api.get('/admin/site-content/')
    const at = data.oils.findIndex((o) => o.name === oil.name && o.image === oil.image)
    if (at < 0) {
      setContent(data)
      throw new Error('stale')
    }
    const oils = change(data.oils, at)
    setContent((await api.patch('/admin/site-content/', { oils })).data)
  }
  const uploadOil = (key, oil, file) => run(key, async () => {
    const fd = new FormData()
    fd.append('image', await prepareImage(file))
    const { image } = (await api.post('/admin/site-content/oil-image/', fd)).data
    await saveOils(oil, (list, at) => list.map((o, i) => (i === at ? { ...o, image } : o)))
  }, changed)
  const removeOil = async (key, oil) => {
    if (!await askConfirm(tr(`«${oil.name}» هيتحذف من قسم الزيوت بصورته واسمه.`, `“${oil.name}” is deleted from the oils section, photo and name.`),
      { title: tr('حذف الزيت ده؟', 'Delete this oil?'), confirmLabel: tr('حذف', 'Delete'), tone: 'danger' })) return
    run(key, () => saveOils(oil, (list, at) => list.filter((_, i) => i !== at)), tr('اتحذف من الموقع', 'Deleted from the site'))
  }

  // ── العروض ──
  const patchOffer = async (o, fd) => {
    const { data } = await api.patch(`/admin/offers/${o.id}/`, fd)
    setOffers((list) => list.map((x) => (x.id === o.id ? data : x)))
  }
  const uploadOffer = (o, file) => run(`offer-${o.id}`, async () => {
    const fd = new FormData()
    await appendImage(fd, file)
    await patchOffer(o, fd)
  }, changed)
  const removeOfferImage = async (o) => {
    if (!await askConfirm(tr('العرض نفسه هيفضل في الموقع، من غير صورة.', 'The offer itself stays on the site, without a photo.'),
      { title: tr('حذف صورة العرض؟', 'Delete the offer photo?'), confirmLabel: tr('حذف الصورة', 'Delete photo'), tone: 'danger' })) return
    run(`offer-${o.id}`, () => patchOffer(o, { remove_image: true }), tr('صورة العرض اتحذفت', 'Offer photo deleted'))
  }

  // ── معرض الصور ──
  const addToGallery = async (files) => {
    setAdding(`1 / ${files.length}`)
    const { added, failed, error } = await uploadGalleryPhotos(files, { onProgress: (n, all) => setAdding(`${n} / ${all}`) })
    setAdding('')
    setGallery((list) => [...added].reverse().concat(list))
    if (added.length) showToast(tr(`اتضاف للمعرض: ${added.length}`, `Added to the gallery: ${added.length}`))
    if (failed.length) showToast(`${tr(`صور متضافتش: ${failed.length}`, `Not added: ${failed.length}`)}. ${apiErrorMessage(error, tr('جرّب ترفعها تاني', 'Try uploading them again'))}`, 'error')
  }
  const uploadGallery = (g, file) => run(`gallery-${g.id}`, async () => {
    const fd = new FormData()
    await appendImage(fd, file)
    const { data } = await api.patch(`/admin/gallery/${g.id}/`, fd)
    setGallery((list) => list.map((x) => (x.id === g.id ? data : x)))
  }, changed)
  const removeGallery = async (g) => {
    if (!await askConfirm(t('gallery.confirmDelete', { name: g.title_ar }), { confirmLabel: tr('حذف الصورة', 'Delete photo') })) return
    run(`gallery-${g.id}`, async () => {
      await api.delete(`/admin/gallery/${g.id}/`)
      setGallery((list) => list.filter((x) => x.id !== g.id))
    }, tr('الصورة اتحذفت من المعرض', 'Photo deleted from the gallery'))
  }

  const change = tr('تغيير الصورة', 'Change photo')
  const upload = tr('رفع صورة', 'Upload photo')
  const remove = tr('حذف', 'Delete')

  return (
    <div>
      <p className="mt-2 max-w-[65ch] text-sm text-slate-600 dark:text-slate-400">
        {tr('كل صور الموقع هنا. اختار الصورة من الموبايل أو الكمبيوتر، وبتتصغّر وتظهر في الموقع على طول.',
          'Every photo on the site is here. Pick one from your phone or computer; it is resized and goes live right away.')}
      </p>

      <Section title={tr('الصور الأساسية', 'Main photos')}>
        {SLOTS.map((slot) => {
          const value = content.images[slot.key]
          const hidden = value === HIDDEN
          const [title, note] = slot[isAr ? 'ar' : 'en']
          const fallback = slot.key === 'logo_dark' ? content.images.logo || slot.fallback : slot.fallback
          return (
            <PhotoCard key={slot.key} title={title} note={note} fit={slot.fit} dark={slot.dark} busy={busy[slot.key]}
              src={hidden ? null : value || fallback} emptyText={tr('محذوفة من الموقع', 'Deleted from the site')}>
              <PickButton onFiles={([f]) => uploadSlot(slot, f)} label={`${hidden ? upload : change}: ${title}`}>{hidden ? upload : change}</PickButton>
              {value && <button type="button" onClick={() => resetSlot(slot)} className={secondary}>{tr('رجّع الأصلية', 'Restore original')}</button>}
              {slot.hideable && !hidden && <button type="button" onClick={() => hideSlot(slot)} className={danger}>{remove}</button>}
            </PhotoCard>
          )
        })}
      </Section>

      <Section
        title={tr('معرض الصور', 'Photo gallery')}
        hint={tr('تقدر تختار أكتر من صورة مرة واحدة. اسم الصورة وترتيبها والفيديوهات من صفحة «المعرض».', 'You can pick several photos at once. Titles and videos are on the “Gallery” page.')}
        action={
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onNavigate('gallery')} className={secondary}>{tr('افتح المعرض', 'Open gallery')}</button>
            <span className={adding ? 'pointer-events-none opacity-60' : ''} aria-live="polite">
              <PickButton multiple onFiles={addToGallery}>{adding ? <>{tr('جاري الرفع', 'Uploading')}&nbsp;<bdi dir="ltr">{adding}</bdi></> : tr('إضافة صور', 'Add photos')}</PickButton>
            </span>
          </div>
        }
      >
        {gallery.map((g) => (
          <PhotoCard key={g.id} title={isAr ? g.title_ar : g.title_en || g.title_ar} src={g.thumb_url || g.image} busy={busy[`gallery-${g.id}`]}
            note={g.is_active ? null : tr('مخفية من الموقع', 'Hidden from the site')} emptyText={tr('من غير صورة', 'No photo')}>
            <PickButton onFiles={([f]) => uploadGallery(g, f)}>{g.image ? change : upload}</PickButton>
            <button type="button" onClick={() => removeGallery(g)} className={danger}>{remove}</button>
          </PhotoCard>
        ))}
        {gallery.length === 0 && <li className="text-sm text-slate-600 dark:text-slate-400">{tr('مفيش صور في المعرض لسه.', 'No photos in the gallery yet.')}</li>}
      </Section>

      <Section
        title={tr('صور الزيوت', 'Oil photos')}
        action={<button type="button" onClick={() => onNavigate('content')} className={secondary}>{tr('إضافة زيت أو تعديل اسمه', 'Add an oil or edit its name')}</button>}
      >
        {(content.oils || []).map((o, i) => {
          const key = `oil-${i}`
          return (
            <PhotoCard key={`${o.name}-${o.image}`} title={o.name} src={OIL_PHOTOS[o.image]?.small || o.image} busy={busy[key]}>
              <PickButton onFiles={([f]) => uploadOil(key, o, f)} label={`${change}: ${o.name}`}>{change}</PickButton>
              <button type="button" onClick={() => removeOil(key, o)} className={danger}>{remove}</button>
            </PhotoCard>
          )
        })}
        {!content.oils?.length && <li className="text-sm text-slate-600 dark:text-slate-400">{tr('قسم الزيوت فاضي، فمش ظاهر في الموقع.', 'The oils section is empty, so it is not on the site.')}</li>}
      </Section>

      <Section
        title={tr('صور العروض', 'Offer photos')}
        action={<button type="button" onClick={() => onNavigate('offers')} className={secondary}>{tr('إضافة عرض أو تعديله', 'Add or edit an offer')}</button>}
      >
        {offers.map((o) => (
          <PhotoCard key={o.id} title={isAr ? o.title_ar : o.title_en || o.title_ar} src={o.image} busy={busy[`offer-${o.id}`]}
            emptyText={tr('العرض ده من غير صورة', 'This offer has no photo')}>
            <PickButton onFiles={([f]) => uploadOffer(o, f)}>{o.image ? change : upload}</PickButton>
            {o.image && <button type="button" onClick={() => removeOfferImage(o)} className={danger}>{remove}</button>}
          </PhotoCard>
        ))}
        {offers.length === 0 && <li className="text-sm text-slate-600 dark:text-slate-400">{tr('مفيش عروض لسه.', 'No offers yet.')}</li>}
      </Section>
    </div>
  )
}
