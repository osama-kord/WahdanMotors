import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import { showToast } from '../components/Toast'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = {
  name_ar: '',
  name_en: '',
  address_ar: '',
  address_en: '',
  phone: '',
  whatsapp: '',
  latitude: '',
  longitude: '',
  google_maps_url: '',
  is_active: true,
}

export default function LocationPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [locations, setLocations] = useState([])
  const [listState, setListState] = useState('loading')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setListState('loading')
    api
      .get('/admin/locations/')
      .then((res) => {
        setLocations(res.data)
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const openAdd = () => {
    setForm(emptyForm)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (l) => {
    setForm({
      name_ar: l.name_ar,
      name_en: l.name_en || '',
      address_ar: l.address_ar,
      address_en: l.address_en || '',
      phone: l.phone || '',
      whatsapp: l.whatsapp || '',
      latitude: l.latitude || '',
      longitude: l.longitude || '',
      google_maps_url: l.google_maps_url || '',
      is_active: l.is_active,
    })
    setEditingId(l.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name_ar.trim() || !form.address_ar.trim()) {
      setFormError(t('location.required'))
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      ...form,
      latitude: form.latitude || null,
      longitude: form.longitude || null,
    }
    try {
      if (editingId) {
        await api.patch(`/admin/locations/${editingId}/`, payload)
      } else {
        await api.post('/admin/locations/', payload)
      }
      setShowForm(false)
      load()
    } catch (err) {
      setFormError(apiErrorMessage(err, t('location.saveError')))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (l) => {
    if (!await askConfirm(t('location.confirmDelete', { name: l.name_ar }))) return
    const snapshot = locations
    setLocations((list) => list.filter((row) => row.id !== l.id))
    showToast(isAr ? 'تم حذف الموقع' : 'Location deleted')
    try {
      await api.delete(`/admin/locations/${l.id}/`)
    } catch {
      setLocations(snapshot)
      showToast(isAr ? 'مش قادرين نحذف الموقع' : 'Could not delete the location', 'error')
    }
  }

  const toggleActive = async (l) => {
    const next = !l.is_active
    setLocations((list) => list.map((row) => (row.id === l.id ? { ...row, is_active: next } : row)))
    showToast(next ? (isAr ? 'تم إظهار الموقع' : 'Location shown') : (isAr ? 'تم إخفاء الموقع' : 'Location hidden'))
    try {
      await api.patch(`/admin/locations/${l.id}/`, { is_active: next })
    } catch {
      setLocations((list) => list.map((row) => (row.id === l.id ? { ...row, is_active: !next } : row)))
      showToast(isAr ? 'مش قادرين نحفظ التغيير' : 'Could not save the change', 'error')
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 lg:max-w-none lg:px-0 lg:py-0">
      <p className="mb-6 text-slate-600 dark:text-slate-300">{t('location.subtitle')}</p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={openAdd}
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600"
        >
          {t('location.add')}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="mb-6 grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2 dark:border-amber-900 dark:bg-slate-900"
        >
          <h3 className="font-bold sm:col-span-2">
            {editingId ? t('location.editTitle') : t('location.addTitle')}
          </h3>
          <input
            className={inputClass}
            placeholder={t('location.nameAr')}
            value={form.name_ar}
            onChange={set('name_ar')}
          />
          <input
            className={inputClass}
            placeholder={t('location.nameEn')}
            value={form.name_en}
            onChange={set('name_en')}
          />
          <input
            className={inputClass}
            placeholder={t('location.addressAr')}
            value={form.address_ar}
            onChange={set('address_ar')}
          />
          <input
            className={inputClass}
            placeholder={t('location.addressEn')}
            value={form.address_en}
            onChange={set('address_en')}
          />
          <input
            className={inputClass}
            placeholder={t('location.phone')}
            dir="ltr"
            value={form.phone}
            onChange={set('phone')}
          />
          <input
            className={inputClass}
            placeholder={t('location.whatsapp')}
            dir="ltr"
            value={form.whatsapp}
            onChange={set('whatsapp')}
          />
          <input
            className={inputClass}
            placeholder={t('location.googleMaps')}
            value={form.google_maps_url}
            onChange={set('google_maps_url')}
          />
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('location.active')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
              />
              {t('location.showOnSite')}
            </label>
          </div>
          {formError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-2">{formError}</p>}
          <FormActions className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
            >
              {saving ? t('location.saving') : t('location.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-6 py-2 text-sm font-semibold dark:border-slate-700"
            >
              {t('location.cancel')}
            </button>
          </FormActions>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && locations.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('location.empty')}</p>
      )}

            {listState === 'ready' && locations.length > 0 && (
        <div className="mt-6 grid gap-3">
          {locations.map((l) => (
            <div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="min-w-0">
                <div className="text-base font-black leading-tight">{isAr ? l.name_ar : (l.name_en || l.name_ar)}</div>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div className="col-span-2">
                  <dt className={labelClass}>{t('location.address')}</dt>
                  <dd className="mt-0.5">{isAr ? l.address_ar : (l.address_en || l.address_ar)}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.phone')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap">{l.phone || '—'}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.whatsapp')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap">{l.whatsapp || l.phone || '—'}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.maps')}</dt>
                  <dd className="mt-0.5">
                    {l.google_maps_url ? (
                      <a href={l.google_maps_url} target="_blank" rel="noreferrer" className="text-sm text-orange-700 hover:underline dark:text-amber-400">{t('location.openMaps')}</a>
                    ) : ('—')}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{t('location.active')}</dt>
                  <dd className="mt-1">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={l.is_active}
                        onChange={() => toggleActive(l)}
                        className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
                      />
                      {l.is_active ? t('location.yes') : t('location.no')}
                    </label>
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button onClick={() => openEdit(l)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">{t('location.edit')}</button>
                <button onClick={() => remove(l)} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 dark:border-red-900">{t('location.delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}

    </section>
  )
}
