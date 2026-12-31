import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { prepareImage } from '../utils/imageUpload'
import { formatDate, dateSelectLabels } from '../utils/dates'
import { money } from '../utils/money'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import DateSelect from '../components/DateSelect'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const THIS_YEAR = new Date().getFullYear()

const emptyForm = {
  title_ar: '',
  title_en: '',
  description_ar: '',
  description_en: '',
  price: '',
  old_price: '',
  service_id: '',
  starts_on: '',
  ends_on: '',
  is_active: true,
  sort_order: 0,
  image: null,
  remove_image: false,
}

const TEXT = {
  ar: {
    intro: 'العرض بيظهر في الصفحة الرئيسية للموقع في المدة اللي تحددها بس، وبيختفي لوحده لما تخلص.',
    add: 'عرض جديد',
    addTitle: 'عرض جديد',
    editTitle: 'تعديل العرض',
    titleAr: 'اسم العرض (عربي)',
    titleEn: 'اسم العرض (إنجليزي)',
    descAr: 'التفاصيل (عربي)',
    descEn: 'التفاصيل (إنجليزي)',
    descHint: 'إيه اللي داخل في العرض، مثلًا: زيت وفلتر وفحص 20 نقطة',
    price: 'سعر العرض',
    oldPrice: 'السعر قبل العرض',
    oldPriceHint: 'اختياري: بيظهر مشطوب جنب سعر العرض',
    service: 'الخدمة المرتبطة',
    serviceHint: 'لما العميل يدوس «احجز العرض» الخدمة دي بتتختار له',
    noService: 'من غير خدمة',
    starts: 'يبدأ من',
    startsHint: 'فاضي = من النهارده',
    ends: 'ينتهي في',
    endsHint: 'فاضي = مفتوح لحد ما توقفه',
    image: 'صورة العرض',
    imageHint: 'أي صورة: هتتحول WebP وتتصغر تلقائيًا قبل الرفع',
    removeImage: 'شيل الصورة',
    show: 'إظهار العرض في الموقع',
    save: 'حفظ',
    saving: 'بيتحفظ…',
    cancel: 'إلغاء',
    delete: 'حذف',
    edit: 'تعديل',
    hide: 'إخفاء',
    unhide: 'إظهار',
    required: 'اكتب اسم العرض بالعربي',
    saveError: 'مش قادرين نحفظ العرض',
    added: 'اتضاف العرض',
    updated: 'اتحفظ التعديل',
    deleted: 'اتحذف العرض',
    deleteError: 'مش قادرين نحذف العرض',
    confirmDelete: (n) => `تحذف عرض «${n}»؟`,
    empty: 'مفيش عروض لسه. دوس «عرض جديد» عشان تنزّل أول عرض.',
    loading: 'بيحمّل…',
    loadError: 'مش قادرين نجيب العروض',
    egp: 'ج.م',
    until: 'لحد',
    from: 'من',
    noEnd: 'مفتوح',
    status: { live: 'ظاهر دلوقتي', scheduled: 'لسه مبدأش', expired: 'خلص', hidden: 'متخفي' },
  },
  en: {
    intro: 'An offer shows on the home page only during the dates you set, and disappears by itself when it ends.',
    add: 'New offer',
    addTitle: 'New offer',
    editTitle: 'Edit offer',
    titleAr: 'Offer name (Arabic)',
    titleEn: 'Offer name (English)',
    descAr: 'Details (Arabic)',
    descEn: 'Details (English)',
    descHint: 'What the offer includes, e.g. oil, filter and a 20-point check',
    price: 'Offer price',
    oldPrice: 'Price before the offer',
    oldPriceHint: 'Optional: shown struck through next to the offer price',
    service: 'Linked service',
    serviceHint: 'When the customer taps “Book this offer”, this service is preselected',
    noService: 'No service',
    starts: 'Starts on',
    startsHint: 'Empty = from today',
    ends: 'Ends on',
    endsHint: 'Empty = open until you stop it',
    image: 'Offer photo',
    imageHint: 'Any photo: converted to WebP and resized before upload',
    removeImage: 'Remove photo',
    show: 'Show the offer on the site',
    save: 'Save',
    saving: 'Saving…',
    cancel: 'Cancel',
    delete: 'Delete',
    edit: 'Edit',
    hide: 'Hide',
    unhide: 'Show',
    required: 'Enter the offer name in Arabic',
    saveError: 'Could not save the offer',
    added: 'Offer added',
    updated: 'Changes saved',
    deleted: 'Offer deleted',
    deleteError: 'Could not delete the offer',
    confirmDelete: (n) => `Delete the offer “${n}”?`,
    empty: 'No offers yet. Tap “New offer” to post the first one.',
    loading: 'Loading…',
    loadError: 'Could not load offers',
    egp: 'EGP',
    until: 'until',
    from: 'from',
    noEnd: 'open-ended',
    status: { live: 'Live now', scheduled: 'Not started', expired: 'Ended', hidden: 'Hidden' },
  },
}

const STATUS_STYLE = {
  live: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
  scheduled: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
  expired: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
  hidden: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
}

export default function OffersPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = TEXT[isAr ? 'ar' : 'en']
  const [items, setItems] = useState([])
  const [services, setServices] = useState([])
  const [listState, setListState] = useState('loading')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [preview, setPreview] = useState(null)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setListState('loading')
    api
      .get('/admin/offers/')
      .then((res) => {
        setItems(res.data)
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [])

  useEffect(() => {
    load()
    api.get('/admin/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [load])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const openAdd = () => {
    setForm(emptyForm)
    setPreview(null)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (o) => {
    setForm({
      title_ar: o.title_ar,
      title_en: o.title_en || '',
      description_ar: o.description_ar || '',
      description_en: o.description_en || '',
      price: o.price ?? '',
      old_price: o.old_price ?? '',
      service_id: o.service_id ?? '',
      starts_on: o.starts_on || '',
      ends_on: o.ends_on || '',
      is_active: o.is_active,
      sort_order: o.sort_order,
      image: null,
      remove_image: false,
    })
    setPreview(o.image)
    setEditingId(o.id)
    setFormError('')
    setShowForm(true)
  }

  const onImage = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setForm({ ...form, image: file, remove_image: false })
    setPreview(URL.createObjectURL(file))
  }

  const removeImage = () => {
    setForm({ ...form, image: null, remove_image: true })
    setPreview(null)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.title_ar.trim()) {
      setFormError(L.required)
      return
    }
    setSaving(true)
    setFormError('')
    const fd = new FormData()
    for (const key of ['title_ar', 'title_en', 'description_ar', 'description_en', 'price', 'old_price', 'service_id', 'starts_on', 'ends_on', 'sort_order']) {
      fd.append(key, form[key] ?? '')
    }
    fd.append('is_active', form.is_active ? '1' : '0')
    if (form.remove_image) fd.append('remove_image', '1')
    try {
      if (form.image) fd.append('image', await prepareImage(form.image))
      if (editingId) await api.patch(`/admin/offers/${editingId}/`, fd)
      else await api.post('/admin/offers/', fd)
      showToast(editingId ? L.updated : L.added)
      setShowForm(false)
      load()
    } catch (err) {
      setFormError(apiErrorMessage(err, L.saveError))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (o) => {
    if (!await askConfirm(L.confirmDelete(o.title_ar))) return
    const snapshot = items
    setItems((list) => list.filter((row) => row.id !== o.id))
    setShowForm(false)
    try {
      await api.delete(`/admin/offers/${o.id}/`)
      showToast(L.deleted)
    } catch {
      setItems(snapshot)
      showToast(L.deleteError, 'error')
    }
  }

  const toggleActive = async (o) => {
    try {
      const res = await api.patch(`/admin/offers/${o.id}/`, { is_active: !o.is_active })
      setItems((list) => list.map((row) => (row.id === o.id ? res.data : row)))
    } catch (err) {
      showToast(apiErrorMessage(err, L.saveError), 'error')
    }
  }

  const editing = editingId ? items.find((o) => o.id === editingId) : null
  const priceLine = (o) =>
    o.price != null && (
      <p className="mt-2 flex flex-wrap items-baseline gap-2">
        <span className="text-lg font-extrabold text-slate-950 dark:text-white"><bdi>{money(o.price)}</bdi> {L.egp}</span>
        {o.old_price != null && <s className="text-sm text-slate-500 dark:text-slate-400"><bdi>{money(o.old_price)}</bdi></s>}
      </p>
    )
  const dateLine = (o) => {
    if (!o.starts_on && !o.ends_on) return L.noEnd
    const parts = []
    if (o.starts_on) parts.push(`${L.from} ${formatDate(o.starts_on, isAr)}`)
    parts.push(o.ends_on ? `${L.until} ${formatDate(o.ends_on, isAr)}` : L.noEnd)
    return parts.join(' · ')
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 lg:max-w-none lg:px-0 lg:py-0">
      <p className="mb-6 text-slate-600 dark:text-slate-300">{L.intro}</p>
      <div className="mb-6">
        <button onClick={openAdd} className="min-h-11 rounded-lg bg-signal-500 px-5 py-2 text-sm font-bold text-white hover:bg-signal-600">
          {L.add}
        </button>
      </div>

      <Drawer
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? `${L.editTitle} · ${editing?.title_ar || ''}` : L.addTitle}
        onSubmit={submit}
        footer={
          <>
            <button type="submit" disabled={saving} className={drawerBtn.primary}>{saving ? L.saving : L.save}</button>
            <button type="button" onClick={() => setShowForm(false)} className={drawerBtn.secondary}>{L.cancel}</button>
            {editing && <button type="button" onClick={() => remove(editing)} className={drawerBtn.danger}>{L.delete}</button>}
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={L.titleAr} required>
            <input className={fieldClass} value={form.title_ar} onChange={set('title_ar')} maxLength={150} />
          </Field>
          <Field label={L.titleEn}>
            <input className={fieldClass} dir="ltr" value={form.title_en} onChange={set('title_en')} maxLength={150} />
          </Field>
          <Field label={L.descAr} hint={L.descHint} className="sm:col-span-2">
            <textarea className={`${fieldClass} min-h-20`} rows={3} value={form.description_ar} onChange={set('description_ar')} maxLength={2000} />
          </Field>
          <Field label={L.descEn} className="sm:col-span-2">
            <textarea className={`${fieldClass} min-h-20`} dir="ltr" rows={2} value={form.description_en} onChange={set('description_en')} maxLength={2000} />
          </Field>
          <Field label={L.price}>
            <input className={fieldClass} type="number" min="0" step="any" inputMode="decimal" dir="ltr" value={form.price} onChange={set('price')} />
          </Field>
          <Field label={L.oldPrice} hint={L.oldPriceHint}>
            <input className={fieldClass} type="number" min="0" step="any" inputMode="decimal" dir="ltr" value={form.old_price} onChange={set('old_price')} />
          </Field>
          <Field label={L.service} hint={L.serviceHint} className="sm:col-span-2">
            <select className={fieldClass} value={form.service_id} onChange={set('service_id')}>
              <option value="">{L.noService}</option>
              {services.map((s) => <option key={s.id} value={s.id}>{isAr ? s.name_ar : (s.name_en || s.name_ar)}</option>)}
            </select>
          </Field>
          <Field label={L.starts} hint={L.startsHint}>
            <DateSelect value={form.starts_on} onChange={(v) => setForm((f) => ({ ...f, starts_on: v }))} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={THIS_YEAR - 1} maxYear={THIS_YEAR + 2} />
          </Field>
          <Field label={L.ends} hint={L.endsHint}>
            <DateSelect value={form.ends_on} onChange={(v) => setForm((f) => ({ ...f, ends_on: v }))} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={THIS_YEAR - 1} maxYear={THIS_YEAR + 2} />
          </Field>
          <Field label={L.image} hint={L.imageHint} className="sm:col-span-2">
            <input
              type="file"
              accept="image/*"
              onChange={onImage}
              className="block w-full rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-plate-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white dark:border-slate-700 dark:text-slate-300"
            />
            {preview && (
              <span className="mt-2 flex items-end gap-3">
                <img src={preview} alt="" className="h-28 w-40 rounded-lg border border-slate-200 object-cover dark:border-slate-700" />
                <button type="button" onClick={removeImage} className="min-h-11 text-sm font-semibold text-red-700 hover:underline dark:text-red-400">{L.removeImage}</button>
              </span>
            )}
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 sm:col-span-2 dark:border-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-5 w-5 rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
            />
            <span className="text-sm font-semibold">{L.show}</span>
          </label>
        </div>
        {formError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">{formError}</p>}
      </Drawer>

      {listState === 'loading' && <p className="text-slate-500 dark:text-slate-400">{L.loading}</p>}
      {listState === 'error' && <p className="text-red-700 dark:text-red-400">{L.loadError}</p>}
      {listState === 'ready' && items.length === 0 && (
        <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-slate-500 dark:border-slate-700 dark:text-slate-400">{L.empty}</p>
      )}

      {listState === 'ready' && items.length > 0 && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((o) => (
            <li key={o.id} className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${o.status === 'expired' || o.status === 'hidden' ? 'opacity-75' : ''}`}>
              {o.image ? (
                <img src={o.image} alt="" loading="lazy" decoding="async" className="aspect-[16/9] w-full object-cover" />
              ) : (
                <div aria-hidden="true" className="flex aspect-[16/9] w-full items-center justify-center bg-slate-100 text-3xl font-extrabold text-slate-300 dark:bg-slate-800 dark:text-slate-600">%</div>
              )}
              <div className="flex flex-1 flex-col p-4">
                <span className={`self-start rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLE[o.status]}`}>{L.status[o.status]}</span>
                <h3 className="mt-2 font-extrabold leading-snug text-slate-950 dark:text-white">{isAr ? o.title_ar : (o.title_en || o.title_ar)}</h3>
                {priceLine(o)}
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{dateLine(o)}</p>
                <div className="mt-auto flex gap-2 pt-4">
                  <button onClick={() => openEdit(o)} className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{L.edit}</button>
                  <button onClick={() => toggleActive(o)} className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">{o.is_active ? L.hide : L.unhide}</button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
