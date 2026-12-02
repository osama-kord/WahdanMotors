import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { waLink } from '../utils/whatsapp'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = {
  name: '',
  phone: '',
  car_type: '',
  car_model: '',
  plate_number: '',
  notes: '',
  next_maintenance_date: '',
}

export default function CustomersPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [customers, setCustomers] = useState([])
  const [listState, setListState] = useState('loading')
  const [search, setSearch] = useState('')
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const [sending, setSending] = useState({})

  const [listError, setListError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const load = useCallback(() => {
    let cancelled = false
    const run = (attempt) => {
      setListState('loading')
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
      api
        .get(`/admin/customers/${query}`)
        .then((res) => {
          if (cancelled) return
          if (!Array.isArray(res.data)) {
            setListError(isAr ? 'رد غير متوقع من السيرفر' : 'Unexpected response from the server')
            setListState('error')
            return
          }
          setCustomers(res.data)
          setListError('')
          setListState('ready')
        })
        .catch((err) => {
          if (cancelled) return
          if (attempt < 1) {
            setTimeout(() => !cancelled && run(attempt + 1), 1500)
            return
          }
          const status = err?.response?.status
          setListError(status ? `${isAr ? 'خطأ' : 'Error'} ${status}` : (isAr ? 'مش قادرين نوصل للسيرفر' : 'Could not reach the server'))
          setListState('error')
        })
    }
    run(0)
    return () => { cancelled = true }
  }, [search, reloadKey, isAr])

  useEffect(() => {
    const cleanup = load()
    return typeof cleanup === 'function' ? cleanup : undefined
  }, [load])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const openAdd = () => {
    setForm(emptyForm)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (c) => {
    setForm({
      name: c.name,
      phone: c.phone,
      car_type: c.car_type,
      car_model: c.car_model,
      plate_number: c.plate_number,
      notes: c.notes,
      next_maintenance_date: c.next_maintenance_date || '',
    })
    setEditingId(c.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim() || !form.car_type.trim() || !form.car_model.trim()) {
      setFormError(t('customers.required'))
      return
    }
    setSaving(true)
    setFormError('')
    const payload = { ...form, next_maintenance_date: form.next_maintenance_date || null }
    try {
      if (editingId) {
        await api.patch(`/admin/customers/${editingId}/`, payload)
      } else {
        await api.post('/admin/customers/', payload)
      }
      setShowForm(false)
      load()
    } catch {
      setFormError(t('customers.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (c) => {
    if (!window.confirm(t('customers.confirmDelete', { name: c.name }))) return
    try {
      await api.delete(`/admin/customers/${c.id}/`)
      load()
    } catch (err) {
      const detail = err?.response?.data?.detail
      window.alert(detail || t('admin.error'))
    }
  }

  const sendDirect = async (c) => {
    setSending({ ...sending, [c.id]: true })
    try {
      await api.post('/admin/send-whatsapp/', {
        phone: c.phone,
        message: welcomeMsg(c),
      })
      window.alert(t('customers.sent'))
    } catch {
      window.alert(t('customers.sendError'))
    } finally {
      const next = { ...sending }
      delete next[c.id]
      setSending(next)
    }
  }

  const welcomeMsg = (c) =>
    t('customers.welcomeMsg', { name: c.name, car: `${c.car_type} ${c.car_model}` })

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder={t('customers.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          onClick={openAdd}
          className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white hover:bg-amber-600"
        >
          {t('customers.add')}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={submit}
          className="mt-5 grid gap-4 rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:grid-cols-2 dark:border-amber-900 dark:bg-slate-900"
        >
          <h3 className="font-bold sm:col-span-2">
            {editingId ? t('customers.editTitle') : t('customers.addTitle')}
          </h3>
          <input className={inputClass} placeholder={t('customers.name')} value={form.name} onChange={set('name')} />
          <input className={inputClass} placeholder={t('customers.phone')} dir="ltr" value={form.phone} onChange={set('phone')} />
          <input className={inputClass} placeholder={t('customers.carType')} value={form.car_type} onChange={set('car_type')} />
          <input className={inputClass} placeholder={t('customers.carModel')} value={form.car_model} onChange={set('car_model')} />
          <input className={inputClass} placeholder={t('customers.plate')} value={form.plate_number} onChange={set('plate_number')} />
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
              {t('customers.nextMaintenance')}
            </label>
            <input className={inputClass} type="date" value={form.next_maintenance_date} onChange={set('next_maintenance_date')} />
          </div>
          <textarea className={`${inputClass} sm:col-span-2`} rows={2} placeholder={t('customers.notes')} value={form.notes} onChange={set('notes')} />
          {formError && <p className="text-sm text-red-500 sm:col-span-2">{formError}</p>}
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-amber-500 px-6 py-2 text-sm font-bold text-white hover:bg-amber-600 disabled:opacity-60"
            >
              {saving ? t('customers.saving') : t('customers.save')}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-6 py-2 text-sm font-semibold dark:border-slate-700"
            >
              {t('customers.cancel')}
            </button>
          </div>
        </form>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500">{t('admin.loading')}</p>}
      {listState === 'error' && (
        <div className="mt-8">
          <p className="text-red-500">{t('admin.error')}{listError ? ` — ${listError}` : ''}</p>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3 rounded-xl border border-slate-300 px-5 py-2 text-sm font-bold dark:border-slate-700"
          >
            {t('admin.retry')}
          </button>
        </div>
      )}
      {listState === 'ready' && customers.length === 0 && (
        <p className="mt-8 text-slate-500">{t('customers.empty')}</p>
      )}

      {listState === 'ready' && customers.length > 0 && (
        <div className="mt-6 grid gap-3">
          {customers.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="min-w-0">
                <div className="text-base font-black leading-tight">{c.name}</div>
                <div dir="ltr" className="mt-1 whitespace-nowrap font-mono text-sm text-slate-500">
                  {c.phone}
                </div>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div>
                  <dt className={labelClass}>{t('customers.car')}</dt>
                  <dd className="mt-0.5">
                    {c.car_type} {c.car_model}
                  </dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('customers.plate')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap font-mono">
                    {c.plate_number || '—'}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{t('customers.nextMaintenance')}</dt>
                  <dd dir="ltr" className="mt-0.5 inline-block whitespace-nowrap">
                    {c.next_maintenance_date || '—'}
                  </dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <a
                  href={waLink(c.phone, welcomeMsg(c))}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg bg-green-600 px-3 py-2 text-center text-sm font-bold text-white hover:bg-green-700"
                >
                  {t('customers.whatsapp')}
                </a>
                <button
                  disabled={sending[c.id]}
                  onClick={() => sendDirect(c)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700 disabled:opacity-50"
                >
                  {sending[c.id] ? t('admin.sending') : t('customers.sendDirect')}
                </button>
                <button
                  onClick={() => openEdit(c)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700"
                >
                  {t('customers.edit')}
                </button>
                <button
                  onClick={() => remove(c)}
                  className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 dark:border-red-900"
                >
                  {t('customers.delete')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}