import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import { appendImage } from '../utils/imageUpload'
import { DEFAULT_TITLE, uploadGalleryPhotos } from '../utils/galleryUpload'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const emptyForm = {
  kind: 'photo',
  title_ar: '',
  title_en: '',
  image: null,
  video_url: '',
  is_active: true,
  sort_order: 0,
}

export default function GalleryPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [items, setItems] = useState([])
  const [listState, setListState] = useState('loading')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [imagePreview, setImagePreview] = useState(null)
  const [photos, setPhotos] = useState([]) // في الإضافة: كذا صورة مرة واحدة [{file, url}]
  const [progress, setProgress] = useState('')
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setListState('loading')
    api
      .get('/admin/gallery/')
      .then((res) => {
        setItems(res.data)
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const handleImageChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setForm({ ...form, image: file })
    const reader = new FileReader()
    reader.onload = (ev) => setImagePreview(ev.target.result)
    reader.readAsDataURL(file)
  }

  // الإضافة: كل اختيار بيزوّد على اللي قبله
  const addPhotos = (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    setPhotos((list) => [...list, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))])
    setFormError('')
  }
  const dropPhotos = (gone) => {
    gone.forEach((p) => URL.revokeObjectURL(p.url))
    setPhotos((list) => list.filter((p) => !gone.includes(p)))
  }
  const closeForm = () => {
    dropPhotos(photos)
    setShowForm(false)
  }

  const submitPhotos = async () => {
    if (!photos.length) {
      setFormError(t('gallery.imageRequired'))
      return
    }
    setSaving(true)
    setFormError('')
    const { added, failed, error } = await uploadGalleryPhotos(photos.map((p) => p.file), {
      titleAr: form.title_ar, titleEn: form.title_en, isActive: form.is_active,
      onProgress: (n, all) => setProgress(`${n} / ${all}`),
    })
    setSaving(false)
    setProgress('')
    if (added.length) {
      showToast(isAr ? `اتضاف للمعرض: ${added.length}` : `Added to the gallery: ${added.length}`)
      load()
    }
    // اللي فشل بس بيفضل في الفورم عشان يتجرّب تاني من غير ما الباقي يتكرر
    dropPhotos(photos.filter((p) => !failed.includes(p.file)))
    if (failed.length) setFormError(`${isAr ? `صور متضافتش: ${failed.length}` : `Not added: ${failed.length}`}. ${apiErrorMessage(error, t('gallery.saveError'))}`)
    else setShowForm(false)
  }

  const openAdd = () => {
    setForm(emptyForm)
    setEditingId(null)
    setImagePreview(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (item) => {
    setForm({
      kind: item.kind,
      title_ar: item.title_ar,
      title_en: item.title_en || '',
      image: null,
      video_url: item.video_url || '',
      is_active: item.is_active,
      sort_order: item.sort_order,
    })
    setImagePreview(item.image || item.thumb_url || item.url || null)
    setEditingId(item.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!editingId && form.kind === 'photo') {
      submitPhotos()
      return
    }
    if (!form.title_ar.trim()) {
      setFormError(t('gallery.required'))
      return
    }
    if (form.kind === 'photo' && !form.image && !editingId) {
      setFormError(t('gallery.imageRequired'))
      return
    }
    setSaving(true)
    setFormError('')

    const fd = new FormData()
    fd.append('kind', form.kind)
    fd.append('title_ar', form.title_ar)
    fd.append('title_en', form.title_en || '')
    fd.append('video_url', form.video_url || '')
    fd.append('is_active', form.is_active)
    if (form.sort_order !== '' && form.sort_order != null) fd.append('sort_order', form.sort_order)
    if (form.image) await appendImage(fd, form.image)

    try {
      if (editingId) {
        await api.patch(`/admin/gallery/${editingId}/`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      } else {
        await api.post('/admin/gallery/', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      }
      setShowForm(false)
      load()
    } catch (err) {
      setFormError(apiErrorMessage(err, t('gallery.saveError')))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    if (!await askConfirm(t('gallery.confirmDelete', { name: item.title_ar }))) return
    const snapshot = items
    setItems((list) => list.filter((row) => row.id !== item.id))
    try {
      await api.delete(`/admin/gallery/${item.id}/`)
      showToast(isAr ? 'تم حذف العنصر' : 'Item deleted')
    } catch {
      setItems(snapshot)
      showToast(isAr ? 'مش قادرين نحذف العنصر' : 'Could not delete the item', 'error')
    }
  }

  const toggleActive = async (item) => {
    const next = !item.is_active
    setItems((list) => list.map((row) => (row.id === item.id ? { ...row, is_active: next } : row)))
    showToast(next ? (isAr ? 'تم إظهار العنصر' : 'Item shown') : (isAr ? 'تم إخفاء العنصر' : 'Item hidden'))
    try {
      await api.patch(`/admin/gallery/${item.id}/`, { is_active: next })
    } catch {
      setItems((list) => list.map((row) => (row.id === item.id ? { ...row, is_active: !next } : row)))
      showToast(isAr ? 'مش قادرين نحفظ التغيير' : 'Could not save the change', 'error')
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 lg:max-w-none lg:px-0 lg:py-0">
      <p className="mb-6 text-slate-600 dark:text-slate-300">{t('gallery.subtitle')}</p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={openAdd}
          className="rounded-lg bg-signal-500 px-5 py-2 text-sm font-bold text-white hover:bg-signal-600"
        >
          {t('gallery.add')}
        </button>
      </div>

      <Drawer
        open={showForm}
        onClose={closeForm}
        title={editingId ? t('gallery.editTitle') : t('gallery.addTitle')}
        onSubmit={submit}
        footer={
          <>
            <button type="submit" disabled={saving} className={drawerBtn.primary}>
              {saving ? <>{t('gallery.saving')} <bdi dir="ltr">{progress}</bdi></> : t('gallery.save')}
            </button>
            <button type="button" onClick={closeForm} className={drawerBtn.secondary}>
              {t('gallery.cancel')}
            </button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('gallery.type')} className="sm:col-span-2">
            <select
              className={fieldClass}
              value={form.kind}
              onChange={(e) => {
                setForm({ ...form, kind: e.target.value })
                if (e.target.value === 'video') setImagePreview(null)
              }}
            >
              <option value="photo">{t('gallery.photo')}</option>
              <option value="video">{t('gallery.video')}</option>
            </select>
          </Field>
          <Field label={t('gallery.titleAr')} hint={!editingId && form.kind === 'photo' ? (isAr ? `بيتكتب على كل الصور. لو سيبته فاضي: «${DEFAULT_TITLE.ar}»` : `Used for every photo. If empty: “${DEFAULT_TITLE.ar}”`) : undefined}>
            <input className={fieldClass} value={form.title_ar} onChange={set('title_ar')} />
          </Field>
          <Field label={t('gallery.titleEn')}>
            <input className={fieldClass} dir="ltr" value={form.title_en} onChange={set('title_en')} />
          </Field>
          {form.kind === 'photo' && !editingId ? (
            <div className="sm:col-span-2">
              <Field label={isAr ? 'الصور' : 'Photos'} hint={isAr ? 'تقدر تختار أكتر من صورة مرة واحدة' : 'You can pick several photos at once'}>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={saving}
                  onChange={addPhotos}
                  className="block w-full rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-plate-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white dark:border-slate-700 dark:text-slate-300"
                />
              </Field>
              {photos.length > 0 && (
                <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {photos.map((p, i) => (
                    <li key={p.url} className="relative">
                      <img src={p.url} alt={isAr ? `صورة ${i + 1}` : `Photo ${i + 1}`} className="aspect-square w-full rounded-lg object-cover" />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => dropPhotos([p])}
                        aria-label={isAr ? `شيل صورة ${i + 1}` : `Remove photo ${i + 1}`}
                        className="absolute end-1 top-1 grid h-9 w-9 place-items-center rounded-full bg-slate-950/75 text-lg leading-none text-white hover:bg-slate-950"
                      >
                        <span aria-hidden="true">×</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : form.kind === 'photo' ? (
            <Field label={t('gallery.uploadImage')} hint={isAr ? 'أي صورة: هتتحول WebP وتتصغر تلقائيًا قبل الرفع' : 'Any photo: converted to WebP and resized before upload'} className="sm:col-span-2">
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="block w-full rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-plate-700 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-white dark:border-slate-700 dark:text-slate-300"
              />
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt={isAr ? 'معاينة الصورة' : 'Image preview'}
                  className="mt-2 h-32 w-32 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                />
              )}
            </Field>
          ) : (
            <Field label={t('gallery.youtubeUrl')} hint={isAr ? 'انسخ لينك الفيديو من يوتيوب' : 'Paste the YouTube link'} className="sm:col-span-2">
              <input className={fieldClass} dir="ltr" inputMode="url" placeholder="https://youtube.com/watch?v=…" value={form.video_url} onChange={set('video_url')} />
            </Field>
          )}
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 sm:col-span-2 dark:border-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-5 w-5 rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
            />
            <span className="text-sm font-semibold">{t('gallery.showOnSite')}</span>
          </label>
        </div>
        {formError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">{formError}</p>}
      </Drawer>

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && items.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('gallery.empty')}</p>
      )}

      {/* الموبايل: كروت بدل الجدول عشان العنوان ميتكسرش كلمة في كل سطر */}
      {listState === 'ready' && items.length > 0 && (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 md:hidden">
          {items.map((item) => (
            <li
              key={item.id}
              className={`overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 ${item.is_active ? '' : 'opacity-70'}`}
            >
              <div className="flex gap-3 p-3">
                {item.kind === 'photo' && (item.image || item.url) ? (
                  <img
                    src={item.thumb_url || item.image || item.url}
                    alt=""
                    loading="lazy"
                    className="h-20 w-24 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="flex h-20 w-24 shrink-0 items-center justify-center rounded-lg bg-signal-50 text-xs font-bold text-signal-700 dark:bg-signal-900/40 dark:text-signal-200">
                    {item.kind === 'video' ? 'YouTube' : '—'}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{isAr ? item.title_ar : (item.title_en || item.title_ar)}</p>
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs ${
                    item.kind === 'photo'
                      ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      : 'bg-signal-100 text-signal-700 dark:bg-signal-900 dark:text-signal-200'
                  }`}>
                    {item.kind === 'photo' ? t('gallery.photo') : t('gallery.video')}
                  </span>
                  <label className="mt-2 flex min-h-[32px] cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={item.is_active}
                      onChange={() => toggleActive(item)}
                      className="h-5 w-5 rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
                    />
                    {t('gallery.showOnSite')}
                  </label>
                </div>
              </div>
              <div className="grid grid-cols-2 border-t border-slate-100 dark:border-slate-800">
                <button onClick={() => openEdit(item)} className="h-11 text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                  {t('gallery.edit')}
                </button>
                <button
                  onClick={() => remove(item)}
                  className="h-11 border-s border-slate-100 text-sm font-semibold text-red-600 hover:bg-red-50 dark:border-slate-800 dark:hover:bg-red-950/40"
                >
                  {t('gallery.delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {listState === 'ready' && items.length > 0 && (
        <div className="mt-6 hidden overflow-x-auto rounded-xl border md:block border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-sm divide-y divide-slate-200 dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                {['colTitle', 'type', 'preview', 'active', 'actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-bold">
                    {t(`gallery.${h}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="bg-white dark:bg-slate-950">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{isAr ? item.title_ar : (item.title_en || item.title_ar)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${
                      item.kind === 'photo'
                        ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        : 'bg-signal-100 text-signal-700 dark:bg-signal-900 dark:text-signal-200'
                    }`}>
                      {item.kind === 'photo' ? t('gallery.photo') : t('gallery.video')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {item.kind === 'photo' && (item.image || item.url) ? (
                      <img
                        src={item.thumb_url || item.image || item.url}
                        alt="preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                    ) : item.kind === 'video' ? (
                      <span className="text-xs text-plate-700 dark:text-signal-400">YouTube</span>
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.is_active}
                        onChange={() => toggleActive(item)}
                        className="rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
                      />
                      {item.is_active ? t('gallery.yes') : t('gallery.no')}
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => openEdit(item)}
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold dark:border-slate-700"
                      >
                        {t('gallery.edit')}
                      </button>
                      <button
                        onClick={() => remove(item)}
                        className="rounded-lg border border-red-300 px-3 py-2 text-xs font-semibold text-red-600 dark:border-red-900"
                      >
                        {t('gallery.delete')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
