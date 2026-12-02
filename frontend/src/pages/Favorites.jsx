import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { waLink } from '../utils/whatsapp'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = {
  name: '',
  phone: '',
  car_type: '',
  car_model: '',
  plate_number: '',
  notes: '',
}

export default function Favorites() {
  const { t } = useTranslation()
  const [favorites, setFavorites] = useState([])
  const [listState, setListState] = useState('loading')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const load = useCallback(() => {
    setListState('loading')
    const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
    api
      .get(`/favorites/${query}`)
      .then((res) => {
        setFavorites(res.data)
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [search])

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

  const openEdit = (f) => {
    setForm({
      name: f.name,
      phone: f.phone,
      car_type: f.car_type,
      car_model: f.car_model,
      plate_number: f.plate_number,
      notes: f.notes,
    })
    setEditingId(f.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (
      !form.name.trim() ||
      !form.phone.trim() ||
      !form.car_type.trim() ||
      !form.car_model.trim()
    ) {
      setFormError(t('favorites.required'))
      return
    }
    setSaving(true)
    setFormError('')
    try {
      if (editingId) {
        await api.patch(`/favorites/${editingId}/`, form)
      } else {
        await api.post('/favorites/', form)
      }
      setShowForm(false)
      load()
    } catch {
      setFormError(t('favorites.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (f) => {
    if (!window.confirm(t('favorites.confirmDelete', { name: f.name }))) return
    await api.delete(`/favorites/${f.id}/`)
    load()
  }

  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <h1 className="text-3xl font-black mb-6">{t('favorites.title')}</h1>
      <p className="mb-6 text-slate-600 dark:text-slate-300">{t('favorites.subtitle')}</p>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder={t('favorites.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          onClick={openAdd}
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white hover:bg-amber-600"
        >
          {t('favorites.add')}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="mb-6 grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2 dark:border-amber-900 dark:bg-slate-900"
        >
          <h3 className="font-bold sm:col-span-2">
            {editingId ? t('favorites.editTitle') : t('favorites.addTitle')}
          </h3>
          <input className={inputClass} placeholder={t('favorites.name')} value={form.name} onChange={set('name')} />
          <input className={inputClass} placeholder={t('favorites.phone')} dir="ltr" value={form.phone} onChange={set('phone')} />
          <input className={inputClass} placeholder={t('favorites.carType')} value={form.car_type} onChange={set('car_type')} />
          <input className={inputClass} placeholder={t('favorites.carModel')} value={form.car_model} onChange={set('car_model')} />
          <input className={inputClass} placeholder={t('favorites.plate')} value={form.plate_number} onChange={set('plate_number')} />
          <textarea className={`${inputClass} sm:col-span-2`} rows={2} placeholder={t('favorites.notes')} value={form.notes} onChange={set('notes')} />
          {formError && <p className="text-sm text-red-500 sm:col-span-2">{formError}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-60"
            >
              {saving ? t('favorites.saving') : t('favorites.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-6 py-2 text-sm font-semibold dark:border-slate-700"
            >
              {t('favorites.cancel')}
            </button>
          </div>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-500">{t('admin.error')}</p>}
      {listState === 'ready' && favorites.length === 0 && (
        <p className="mt-8 text-slate-500">{t('favorites.empty')}</p>
      )}

            {listState === 'ready' && favorites.length > 0 && (
        <div className="mt-6 grid gap-3">
          {favorites.map((f) => (
            <div key={f.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="min-w-0">
                <div className="text-base font-black leading-tight">{f.name}</div>
                {f.notes && <div className="mt-1 text-sm text-slate-500">{f.notes}</div>}
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div>
                  <dt className={labelClass}>{t('favorites.car')}</dt>
                  <dd className="mt-0.5">{f.car_type} {f.car_model}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('favorites.plate')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap font-mono">{f.plate_number || '—'}</dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{t('favorites.phone')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap font-mono">{f.phone}</dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <a
                  href={waLink(f.phone, t('favorites.welcomeMsg', { name: f.name }))}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-green-600 px-3 py-2 text-center text-sm font-bold text-white hover:bg-green-700"
                >
                  {t('favorites.whatsapp')}
                </a>
                <button onClick={() => openEdit(f)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">{t('favorites.edit')}</button>
                <button onClick={() => remove(f)} className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 dark:border-red-900">{t('favorites.delete')}</button>
              </div>
            </div>
          ))}
        </div>
      )}

    </section>
  )
}
