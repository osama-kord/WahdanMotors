import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const T = {
  ar: {
    title: 'مخزن قطع الغيار',
    subtitle: 'الرصيد الحالي، حدود إعادة الطلب، وأسعار البيع والتكلفة.',
    add: 'قطعة جديدة',
    search: 'بحث بالاسم أو الكود',
    code: 'الكود',
    name: 'الاسم',
    unit: 'الوحدة',
    cost: 'التكلفة',
    price: 'سعر البيع',
    stock: 'الرصيد',
    reorder: 'حد الطلب',
    location: 'المكان',
    value: 'قيمة المخزون',
    low: 'الرصيد قليل',
    save: 'حفظ',
    cancel: 'إلغاء',
    adjust: 'حركة مخزن',
    kindIn: 'إضافة',
    kindOut: 'صرف',
    kindAdjust: 'جرد',
    quantity: 'الكمية',
    reason: 'السبب',
    apply: 'تنفيذ',
    empty: 'مفيش قطع غيار',
    error: 'حصلت مشكلة، جرّب تاني',
    required: 'الكود والاسم مطلوبين',
    totalValue: 'قيمة المخزون كلها',
    lowCount: 'قطع تحت حد الطلب',
    edit: 'تعديل',
  },
  en: {
    title: 'Parts stock',
    subtitle: 'Current quantity, reorder levels, cost and sale price.',
    add: 'New part',
    search: 'Search by name or code',
    code: 'Code',
    name: 'Name',
    unit: 'Unit',
    cost: 'Cost',
    price: 'Sale price',
    stock: 'Qty',
    reorder: 'Reorder at',
    location: 'Location',
    value: 'Stock value',
    low: 'Low stock',
    save: 'Save',
    cancel: 'Cancel',
    adjust: 'Stock movement',
    kindIn: 'Receive',
    kindOut: 'Issue',
    kindAdjust: 'Stock count',
    quantity: 'Qty',
    reason: 'Reason',
    apply: 'Apply',
    empty: 'No parts yet',
    error: 'Something went wrong, try again',
    required: 'Code and name are required',
    totalValue: 'Total stock value',
    lowCount: 'Parts at or below reorder level',
    edit: 'Edit',
  },
}

const emptyForm = { code: '', name_ar: '', name_en: '', unit: 'قطعة', cost_price: '', sale_price: '', stock_qty: '', reorder_level: 3, location: '' }

export default function PartsPanel() {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const [parts, setParts] = useState([])
  const [state, setState] = useState('loading')
  const [search, setSearch] = useState('')
  const [lowOnly, setLowOnly] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [move, setMove] = useState(null)
  const [moveForm, setMoveForm] = useState({ kind: 'in', quantity: 1, reason: '' })

  const load = useCallback(() => {
    setState('loading')
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (lowOnly) params.set('low', '1')
    const q = params.toString()
    api
      .get(`/admin/parts/${q ? `?${q}` : ''}`)
      .then((res) => {
        setParts(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [search, lowOnly])

  useEffect(() => {
    load()
  }, [load])

  const openAdd = () => {
    setForm(emptyForm)
    setEditingId(null)
    setFormError('')
    setShowForm(true)
  }

  const openEdit = (p) => {
    setForm({
      code: p.code, name_ar: p.name_ar, name_en: p.name_en, unit: p.unit,
      cost_price: p.cost_price, sale_price: p.sale_price, stock_qty: p.stock_qty,
      reorder_level: p.reorder_level, location: p.location,
    })
    setEditingId(p.id)
    setFormError('')
    setShowForm(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.code.trim() || !form.name_ar.trim()) {
      setFormError(L.required)
      return
    }
    const payload = {
      ...form,
      cost_price: form.cost_price || 0,
      sale_price: form.sale_price || 0,
      stock_qty: form.stock_qty === '' ? 0 : form.stock_qty,
    }
    try {
      if (editingId) await api.patch(`/admin/parts/${editingId}/`, payload)
      else await api.post('/admin/parts/', payload)
      setShowForm(false)
      load()
    } catch {
      setFormError(L.error)
    }
  }

  const applyMove = async () => {
    try {
      await api.post(`/admin/parts/${move.id}/adjust/`, moveForm)
      setMove(null)
      setMoveForm({ kind: 'in', quantity: 1, reason: '' })
      load()
    } catch (err) {
      setFormError(err?.response?.data?.detail || L.error)
    }
  }

  const totalValue = parts.reduce((sum, p) => sum + Number(p.stock_value || 0), 0)
  const lowCount = parts.filter((p) => p.low_stock).length

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{L.title}</h2>
          <p className="text-sm text-slate-500">{L.subtitle}</p>
        </div>
        <button onClick={openAdd} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
          {L.add}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500">{L.totalValue}</p>
          <p className="text-2xl font-black">{totalValue.toLocaleString()} EGP</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500">{L.lowCount}</p>
          <p className={`text-2xl font-black ${lowCount ? 'text-red-500' : ''}`}>{lowCount}</p>
        </div>
      </div>

      {showForm && (
        <form onSubmit={submit} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-3">
          <input className={inputClass} placeholder={L.code} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <input className={inputClass} placeholder={L.name} value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} />
          <input className={inputClass} placeholder={L.unit} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          <input className={inputClass} type="number" step="0.01" placeholder={L.cost} value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
          <input className={inputClass} type="number" step="0.01" placeholder={L.price} value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} />
          <input className={inputClass} type="number" placeholder={L.stock} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
          <input className={inputClass} type="number" placeholder={L.reorder} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
          <input className={inputClass} placeholder={L.location} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          {formError && <p className="text-sm text-red-500 sm:col-span-3">{formError}</p>}
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white hover:bg-amber-600">{L.save}</button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700">{L.cancel}</button>
          </div>
        </form>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} sm:w-72`} placeholder={L.search} value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          {L.low}
        </label>
      </div>

      {state === 'error' && <p className="mt-4 text-sm text-red-500">{L.error}</p>}
      {state === 'ready' && parts.length === 0 && <p className="mt-4 text-sm text-slate-500">{L.empty}</p>}

            {state === 'ready' && parts.length > 0 && (
        <div className="mt-4 grid gap-3">
          {parts.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-base font-black leading-tight">{p.name_ar}</div>
                  <div dir="ltr" className="mt-1 inline-block whitespace-nowrap font-mono text-sm text-slate-500">{p.code}</div>
                </div>
                {p.low_stock && (
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700 dark:bg-red-950 dark:text-red-300">{L.low}</span>
                )}
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div>
                  <dt className={labelClass}>{L.stock}</dt>
                  <dd className={`mt-0.5 font-bold ${p.low_stock ? 'text-red-500' : ''}`}>{p.stock_qty}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{L.reorder}</dt>
                  <dd className="mt-0.5 text-slate-500">{p.reorder_level}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{L.price}</dt>
                  <dd className="mt-0.5">{Number(p.sale_price).toLocaleString()}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{L.value}</dt>
                  <dd className="mt-0.5">{Number(p.stock_value).toLocaleString()}</dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{L.location}</dt>
                  <dd className="mt-0.5">{p.location || '—'}</dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                <button onClick={() => { setMove(p); setFormError('') }} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-bold text-amber-600 dark:border-amber-800">{L.adjust}</button>
                <button onClick={() => openEdit(p)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">{L.edit}</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {move && (
        <div className="mt-4 rounded-2xl border border-amber-300 p-4 dark:border-amber-800">
          <p className="font-bold">{L.adjust}: {move.name_ar} — {L.stock} {move.stock_qty}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <select className={`${inputClass} w-40`} value={moveForm.kind} onChange={(e) => setMoveForm({ ...moveForm, kind: e.target.value })}>
              <option value="in">{L.kindIn}</option>
              <option value="out">{L.kindOut}</option>
              <option value="adjust">{L.kindAdjust}</option>
            </select>
            <input className={`${inputClass} w-28`} type="number" min="1" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} />
            <input className={`${inputClass} sm:w-64`} placeholder={L.reason} value={moveForm.reason} onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })} />
            <button onClick={applyMove} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-white">{L.apply}</button>
            <button onClick={() => setMove(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">{L.cancel}</button>
          </div>
          {formError && <p className="mt-2 text-sm text-red-500">{formError}</p>}
        </div>
      )}
    </div>
  )
}
