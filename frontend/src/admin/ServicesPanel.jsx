import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { fmtMoney as money } from '../utils/money'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = {
  name_ar: '',
  name_en: '',
  description_ar: '',
  description_en: '',
  duration_minutes: 60,
  price: '',
  is_active: true,
  sort_order: 0,
}

export default function ServicesPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [services, setServices] = useState([])
  const [listState, setListState] = useState('loading')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setListState('loading')
    api
      .get('/admin/services/')
      .then((res) => {
        setServices(res.data)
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

  const openEdit = (s) => {
    setForm({
      name_ar: s.name_ar,
      name_en: s.name_en || '',
      description_ar: s.description_ar || '',
      description_en: s.description_en || '',
      duration_minutes: s.duration_minutes,
      price: s.price || '',
      is_active: s.is_active,
      sort_order: s.sort_order,
    })
    setEditingId(s.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name_ar.trim()) {
      setFormError(t('service.required'))
      return
    }
    setSaving(true)
    setFormError('')
    const payload = {
      ...form,
      price: form.price || null,
    }
    try {
      if (editingId) {
        await api.patch(`/admin/services/${editingId}/`, payload)
      } else {
        await api.post('/admin/services/', payload)
      }
      setShowForm(false)
      load()
    } catch (err) {
      setFormError(apiErrorMessage(err, t('service.saveError')))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (s) => {
    if (!await askConfirm(t('service.confirmDelete', { name: s.name_ar }))) return
    const snapshot = services
    setServices((list) => list.filter((row) => row.id !== s.id))
    showToast(isAr ? 'تم حذف الخدمة' : 'Service deleted')
    try {
      await api.delete(`/admin/services/${s.id}/`)
    } catch (err) {
      setServices(snapshot)
      showToast(err?.response?.data?.detail || (isAr ? 'مش قادرين نحذف الخدمة' : 'Could not delete the service'), 'error')
    }
  }

  const toggleActive = async (s) => {
    const next = !s.is_active
    setServices((list) => list.map((row) => (row.id === s.id ? { ...row, is_active: next } : row)))
    showToast(next ? (isAr ? 'تم إظهار الخدمة' : 'Service shown') : (isAr ? 'تم إخفاء الخدمة' : 'Service hidden'))
    try {
      await api.patch(`/admin/services/${s.id}/`, { is_active: next })
    } catch {
      setServices((list) => list.map((row) => (row.id === s.id ? { ...row, is_active: !next } : row)))
      showToast(isAr ? 'مش قادرين نحفظ التغيير' : 'Could not save the change', 'error')
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 lg:max-w-none lg:px-0 lg:py-0">
      <p className="mb-6 text-slate-600 dark:text-slate-300">{t('service.subtitle')}</p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={openAdd}
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600"
        >
          {t('service.add')}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="mb-6 grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2 dark:border-amber-900 dark:bg-slate-900"
        >
          <h3 className="font-bold sm:col-span-2">
            {editingId ? t('service.editTitle') : t('service.addTitle')}
          </h3>
          <input
            className={inputClass}
            placeholder={t('service.nameAr')}
            value={form.name_ar}
            onChange={set('name_ar')}
          />
          <input
            className={inputClass}
            placeholder={t('service.nameEn')}
            value={form.name_en}
            onChange={set('name_en')}
          />
          <textarea
            className={`${inputClass} sm:col-span-2`}
            rows={2}
            placeholder={t('service.descriptionAr')}
            value={form.description_ar}
            onChange={set('description_ar')}
          />
          <textarea
            className={`${inputClass} sm:col-span-2`}
            rows={2}
            placeholder={t('service.descriptionEn')}
            value={form.description_en}
            onChange={set('description_en')}
          />
          <input
            className={inputClass}
            type="number"
            placeholder={t('service.duration')}
            value={form.duration_minutes}
            onChange={set('duration_minutes')}
          />
          <input
            className={inputClass}
            type="number"
            placeholder={t('service.price')}
            value={form.price}
            onChange={set('price')}
          />
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('service.active')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
              />
              {t('service.showOnSite')}
            </label>
          </div>
          {formError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-2">{formError}</p>}
          <FormActions className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
            >
              {saving ? t('service.saving') : t('service.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-6 py-2 text-sm font-semibold dark:border-slate-700"
            >
              {t('service.cancel')}
            </button>
          </FormActions>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && services.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('service.empty')}</p>
      )}

            {listState === 'ready' && services.length > 0 && (
        <>
        <div className="mt-6 hidden overflow-hidden rounded-2xl border border-slate-200 lg:block dark:border-slate-800">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 text-start">{isAr ? 'الخدمة' : 'Service'}</th>
                <th className="px-3 py-2.5 text-start">{t('service.duration')}</th>
                <th className="px-3 py-2.5 text-start">{t('service.price')}</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="px-3 py-2.5 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="border-t border-slate-100 align-middle dark:border-slate-800">
                  <td className="px-3 py-3 font-black">{isAr ? s.name_ar : (s.name_en || s.name_ar)}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{s.duration_minutes} {t('service.minutes')}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{s.price ? money(s.price) + ' ج.م' : '—'}</td>
                  <td className="px-3 py-3">
                    <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${s.is_active ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                      {s.is_active ? (isAr ? 'شغالة' : 'Active') : (isAr ? 'متوقفة' : 'Paused')}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-nowrap items-center justify-end gap-1.5">
                      <button onClick={() => toggleActive(s)} className="min-h-9 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700">
                        {s.is_active ? (isAr ? 'إيقاف' : 'Pause') : (isAr ? 'تشغيل' : 'Activate')}
                      </button>
                      <button onClick={() => openEdit(s)} className="min-h-9 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700">{t('service.edit')}</button>
                      <button onClick={() => remove(s)} className="min-h-9 whitespace-nowrap rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 dark:border-red-900 dark:text-red-400">{t('service.delete')}</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 grid gap-3 lg:hidden">
          {services.map((s) => (
            <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="min-w-0">
                <div className="text-base font-black leading-tight">{isAr ? s.name_ar : (s.name_en || s.name_ar)}</div>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div>
                  <dt className={labelClass}>{t('service.duration')}</dt>
                  <dd className="mt-0.5">{s.duration_minutes} {t('service.minutes')}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('service.price')}</dt>
                  <dd className="mt-0.5">{s.price ? money(s.price) + ' ج.م' : '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{t('service.active')}</dt>
                  <dd className="mt-1">
                    <label className="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.is_active}
                        onChange={() => toggleActive(s)}
                        className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
                      />
                      {s.is_active ? t('service.yes') : t('service.no')}
                    </label>
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button onClick={() => openEdit(s)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">{t('service.edit')}</button>
                <button onClick={() => remove(s)} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 dark:border-red-900">{t('service.delete')}</button>
              </div>
            </div>
          ))}
        </div>
        </>
      )}

    </section>
  )
}
