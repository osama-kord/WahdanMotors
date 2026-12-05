import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import { showToast } from '../components/Toast'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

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
    setImagePreview(item.thumb_url || item.url || null)
    setEditingId(item.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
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
    if (form.image) fd.append('image', form.image)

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
    showToast(isAr ? 'تم حذف العنصر' : 'Item deleted')
    try {
      await api.delete(`/admin/gallery/${item.id}/`)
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
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600"
        >
          {t('gallery.add')}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="mb-6 grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2 dark:border-amber-900 dark:bg-slate-900"
        >
          <h3 className="font-bold sm:col-span-2">
            {editingId ? t('gallery.editTitle') : t('gallery.addTitle')}
          </h3>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('gallery.type')}
            </label>
            <select
              className={inputClass}
              value={form.kind}
              onChange={(e) => {
                setForm({ ...form, kind: e.target.value })
                if (e.target.value === 'video') setImagePreview(null)
              }}
            >
              <option value="photo">{t('gallery.photo')}</option>
              <option value="video">{t('gallery.video')}</option>
            </select>
          </div>
          <input
            className={inputClass}
            placeholder={t('gallery.titleAr')}
            value={form.title_ar}
            onChange={set('title_ar')}
          />
          <input
            className={inputClass}
            placeholder={t('gallery.titleEn')}
            value={form.title_en}
            onChange={set('title_en')}
          />
          {form.kind === 'photo' ? (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                {t('gallery.uploadImage')}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                className="block w-full text-sm text-slate-600 dark:text-slate-300"
              />
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="preview"
                  className="mt-3 rounded-lg border border-slate-200 w-32 h-32 object-cover dark:border-slate-700"
                />
              )}
            </div>
          ) : (
            <input
              className={inputClass}
              placeholder={t('gallery.youtubeUrl')}
              value={form.video_url}
              onChange={set('video_url')}
            />
          )}
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('gallery.active')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
              />
              {t('gallery.showOnSite')}
            </label>
          </div>
          {formError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-2">{formError}</p>}
          <FormActions className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
            >
              {saving ? t('gallery.saving') : t('gallery.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-6 py-2 text-sm font-semibold dark:border-slate-700"
            >
              {t('gallery.cancel')}
            </button>
          </FormActions>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && items.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('gallery.empty')}</p>
      )}

      {listState === 'ready' && items.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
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
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-200'
                    }`}>
                      {item.kind === 'photo' ? t('gallery.photo') : t('gallery.video')}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {item.kind === 'photo' && item.url ? (
                      <img
                        src={item.thumb_url || item.url}
                        alt="preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                    ) : item.kind === 'video' ? (
                      <span className="text-xs text-orange-700 dark:text-amber-400">YouTube</span>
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
                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
                      />
                      {item.is_active ? t('gallery.yes') : t('gallery.no')}
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => openEdit(item)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                      >
                        {t('gallery.edit')}
                      </button>
                      <button
                        onClick={() => remove(item)}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 dark:border-red-900"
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
