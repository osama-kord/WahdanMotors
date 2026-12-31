import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = {
  name_ar: '',
  name_en: '',
  address_ar: '',
  address_en: '',
  phone: '',
  mobile: '',
  whatsapp: '',
  latitude: '',
  longitude: '',
  google_maps_url: '',
  facebook_url: '',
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
      mobile: l.mobile || '',
      whatsapp: l.whatsapp || '',
      latitude: l.latitude || '',
      longitude: l.longitude || '',
      google_maps_url: l.google_maps_url || '',
      facebook_url: l.facebook_url || '',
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
    try {
      await api.delete(`/admin/locations/${l.id}/`)
      showToast(isAr ? 'تم حذف الموقع' : 'Location deleted')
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
          className="rounded-lg bg-signal-500 px-5 py-2 text-sm font-bold text-white hover:bg-signal-600"
        >
          {t('location.add')}
        </button>
      </div>

      <Drawer
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? t('location.editTitle') : t('location.addTitle')}
        onSubmit={submit}
        footer={
          <>
            <button type="submit" disabled={saving} className={drawerBtn.primary}>
              {saving ? t('location.saving') : t('location.save')}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className={drawerBtn.secondary}>
              {t('location.cancel')}
            </button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('location.nameAr')} required>
            <input className={fieldClass} value={form.name_ar} onChange={set('name_ar')} />
          </Field>
          <Field label={t('location.nameEn')}>
            <input className={fieldClass} dir="ltr" value={form.name_en} onChange={set('name_en')} />
          </Field>
          <Field label={t('location.addressAr')}>
            <input className={fieldClass} value={form.address_ar} onChange={set('address_ar')} />
          </Field>
          <Field label={t('location.addressEn')}>
            <input className={fieldClass} dir="ltr" value={form.address_en} onChange={set('address_en')} />
          </Field>
          <Field label={t('location.phone')}>
            <input className={fieldClass} dir="ltr" type="tel" inputMode="tel" value={form.phone} onChange={set('phone')} />
          </Field>
          <Field label={t('location.mobile')} hint={isAr ? 'بيظهر في الموقع تحت الأرضي' : 'Shown on the site under the landline'}>
            <input className={fieldClass} dir="ltr" type="tel" inputMode="tel" placeholder="01012345678" value={form.mobile} onChange={set('mobile')} />
          </Field>
          <Field label={t('location.whatsapp')} hint={isAr ? 'بالكود الدولي، مثلًا 201012345678' : 'With country code, e.g. 201012345678'}>
            <input className={fieldClass} dir="ltr" type="tel" inputMode="tel" value={form.whatsapp} onChange={set('whatsapp')} />
          </Field>
          <Field label={t('location.googleMaps')} hint={isAr ? 'من جوجل ماب: مشاركة ← نسخ الرابط' : 'In Google Maps: Share → Copy link'}>
            <input className={fieldClass} dir="ltr" inputMode="url" value={form.google_maps_url} onChange={set('google_maps_url')} />
          </Field>
          <Field label={t('location.facebook')} hint={isAr ? 'بيظهر كأيقونة في الفوتر وفي صفحة تواصل معنا' : 'Shown as an icon in the footer and on the contact page'}>
            <input className={fieldClass} dir="ltr" type="url" inputMode="url" placeholder="https://www.facebook.com/…" value={form.facebook_url} onChange={set('facebook_url')} />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 sm:col-span-2 dark:border-slate-700">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
              className="h-5 w-5 rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
            />
            <span className="text-sm font-semibold">{t('location.showOnSite')}</span>
          </label>
        </div>
        {formError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">{formError}</p>}
      </Drawer>

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && locations.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('location.empty')}</p>
      )}

            {listState === 'ready' && locations.length > 0 && (
        <div className="mt-6 grid gap-3">
          {locations.map((l) => (
            <div key={l.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="min-w-0">
                <div className="text-base font-extrabold leading-tight">{isAr ? l.name_ar : (l.name_en || l.name_ar)}</div>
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
                  <dt className={labelClass}>{t('location.mobile')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap">{l.mobile || '—'}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.whatsapp')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap">{l.whatsapp || l.mobile || l.phone || '—'}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.maps')}</dt>
                  <dd className="mt-0.5">
                    {l.google_maps_url ? (
                      <a href={l.google_maps_url} target="_blank" rel="noreferrer" className="text-sm text-plate-700 hover:underline dark:text-signal-400">{t('location.openMaps')}</a>
                    ) : ('—')}
                  </dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('location.facebook')}</dt>
                  <dd className="mt-0.5">
                    {l.facebook_url ? (
                      <a href={l.facebook_url} target="_blank" rel="noreferrer" className="text-sm text-plate-700 hover:underline dark:text-signal-400">{t('location.openFacebook')}</a>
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
                        className="h-4 w-4 rounded border-slate-300 text-plate-700 focus:ring-plate-500 dark:border-slate-700"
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
