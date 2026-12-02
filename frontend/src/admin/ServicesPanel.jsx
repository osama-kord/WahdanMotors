import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { money } from '../utils/money'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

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
    } catch {
      setFormError(t('service.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (s) => {
    if (!window.confirm(t('service.confirmDelete', { name: s.name_ar }))) return
    await api.delete(`/admin/services/${s.id}/`)
    load()
  }

  const toggleActive = async (s) => {
    await api.patch(`/admin/services/${s.id}/`, { is_active: !s.is_active })
    load()
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-12">
      <h1 className="text-3xl font-black mb-6">{t('service.title')}</h1>
      <p className="mb-6 text-slate-600 dark:text-slate-300">{t('service.subtitle')}</p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <button
          onClick={openAdd}
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white hover:bg-amber-600"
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
          {formError && <p className="text-sm text-red-500 sm:col-span-2">{formError}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-60"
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
          </div>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-500">{t('admin.error')}</p>}
      {listState === 'ready' && services.length === 0 && (
        <p className="mt-8 text-slate-500">{t('service.empty')}</p>
      )}

      {listState === 'ready' && services.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-sm divide-y divide-slate-200 dark:divide-slate-800">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                {['name', 'duration', 'price', 'active', 'actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-bold">
                    {t(`service.${h}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {services.map((s) => (
                <tr key={s.id} className="bg-white dark:bg-slate-950">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{isAr ? s.name_ar : (s.name_en || s.name_ar)}</div>
                  </td>
                  <td className="px-4 py-3">{s.duration_minutes} {t('service.minutes')}</td>
                  <td className="px-4 py-3 dir-ltr">{s.price ? money(s.price) + ' ج.م' : '—'}</td>
                  <td className="px-4 py-3">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={s.is_active}
                        onChange={() => toggleActive(s)}
                        className="rounded border-slate-300 text-amber-500 focus:ring-amber-500 dark:border-slate-700"
                      />
                      {s.is_active ? t('service.yes') : t('service.no')}
                    </label>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => openEdit(s)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700"
                      >
                        {t('service.edit')}
                      </button>
                      <button
                        onClick={() => remove(s)}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-600 dark:border-red-900"
                      >
                        {t('service.delete')}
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
