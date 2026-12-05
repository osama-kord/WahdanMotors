import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { apiErrorMessage } from '../utils/apiErrors'
import { useAddons } from './addons'
import api from '../api/client'
import FormActions from '../components/FormActions'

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
    stockLocked: '(بيتغير من حركات المخزن)',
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
    kindLabel: 'نوع الحركة',
    reasonPlaceholder: 'مثال: توريد من المورد',
    currentBalance: 'الرصيد الحالي',
    adjustHint: 'الجرد بيحط الرصيد على الرقم اللي تكتبه، مش بيضيف عليه.',
    history: 'آخر الحركات على القطعة',
    historyLoading: 'بنجيب الحركات...',
    noHistory: 'مفيش حركات على القطعة دي لسه',
    saved: 'اتسجلت الحركة',
    editTitle: 'تعديل القطعة',
    newTitle: 'قطعة جديدة',
    close: 'إغلاق',
    del: 'حذف القطعة',
    delConfirm: 'تحذف القطعة «{name}» نهائيًا؟ مش هتقدر ترجعها.',
    deleted: 'اتحذفت القطعة',
    savedPart: 'اتحفظت التعديلات',
    addedPart: 'اتضافت القطعة',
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
    stockLocked: '(changed by stock movements)',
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
    kindLabel: 'Movement type',
    reasonPlaceholder: 'e.g. supplier delivery',
    currentBalance: 'Current balance',
    adjustHint: 'Stock count sets the balance to the number you enter; it does not add to it.',
    history: 'Recent movements',
    historyLoading: 'Loading movements...',
    noHistory: 'No movements for this part yet',
    saved: 'Movement saved',
    editTitle: 'Edit part',
    newTitle: 'New part',
    close: 'Close',
    del: 'Delete part',
    delConfirm: 'Delete "{name}" permanently? This cannot be undone.',
    deleted: 'Part deleted',
    savedPart: 'Changes saved',
    addedPart: 'Part added',
  },
}

const emptyForm = { code: '', name_ar: '', name_en: '', unit: 'قطعة', cost_price: '', sale_price: '', stock_qty: '', reorder_level: 3, location: '', warranty_days: 0 }

export default function PartsPanel() {
  const { addons } = useAddons()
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
  const [moveNote, setMoveNote] = useState('')
  const [history, setHistory] = useState({ state: 'idle', rows: [] })
  const moveRef = useRef(null)
  const formRef = useRef(null)
  const [partNote, setPartNote] = useState('')
  const [busyDelete, setBusyDelete] = useState(false)

  const load = useCallback((quiet) => {
    if (!quiet) setState('loading')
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
    setPartNote('')
    setMove(null)
    setShowForm(true)
  }

  const openEdit = (p) => {
    setForm({
      code: p.code, name_ar: p.name_ar, name_en: p.name_en, unit: p.unit,
      cost_price: p.cost_price, sale_price: p.sale_price, stock_qty: p.stock_qty,
      reorder_level: p.reorder_level, location: p.location, warranty_days: p.warranty_days || 0,
    })
    setEditingId(p.id)
    setFormError('')
    setPartNote('')
    setMove(null)
    setShowForm(true)
  }

  const closeForm = () => setShowForm(false)

  useEffect(() => {
    if (showForm && formRef.current) {
      formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
      const first = formRef.current.querySelector('input')
      if (first && window.matchMedia('(min-width: 1024px)').matches) first.focus({ preventScroll: true })
    }
  }, [showForm, editingId])

  const removePart = async () => {
    if (!editingId) return
    if (!window.confirm(L.delConfirm.replace('{name}', form.name_ar))) return
    setBusyDelete(true)
    try {
      await api.delete(`/admin/parts/${editingId}/`)
      setShowForm(false)
      setPartNote(L.deleted)
      load(true)
    } catch (err) {
      setFormError(apiErrorMessage(err, L.error))
    } finally {
      setBusyDelete(false)
    }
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
    }
    if (!editingId) payload.stock_qty = form.stock_qty === '' ? 0 : form.stock_qty
    try {
      if (editingId) {
        delete payload.stock_qty
        await api.patch(`/admin/parts/${editingId}/`, payload)
      } else {
        await api.post('/admin/parts/', payload)
      }
      setShowForm(false)
      setPartNote(editingId ? L.savedPart : L.addedPart)
      load(true)
    } catch (err) {
      setFormError(apiErrorMessage(err, L.error))
    }
  }

  const loadHistory = useCallback((partId) => {
    setHistory({ state: 'loading', rows: [] })
    api
      .get(`/admin/parts/${partId}/movements/`)
      .then((res) => setHistory({ state: 'ready', rows: res.data }))
      .catch(() => setHistory({ state: 'error', rows: [] }))
  }, [])

  const openMove = (p) => {
    setMove(p)
    setMoveForm({ kind: 'in', quantity: 1, reason: '' })
    setFormError('')
    setMoveNote('')
    loadHistory(p.id)
  }

  useEffect(() => {
    if (move && moveRef.current) {
      moveRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [move])

  const fmtWhen = (iso) => {
    try {
      return new Date(iso).toLocaleString(i18n.language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    } catch {
      return ''
    }
  }

  const kindText = (kind) => (kind === 'in' ? L.kindIn : kind === 'out' ? L.kindOut : L.kindAdjust)

  const applyMove = async () => {
    if (!move) return
    try {
      await api.post(`/admin/parts/${move.id}/adjust/`, moveForm)
      setMoveForm({ kind: 'in', quantity: 1, reason: '' })
      setFormError('')
      setMoveNote(L.saved)
      load(true)
      loadHistory(move.id)
    } catch (err) {
      setFormError(apiErrorMessage(err, L.error))
    }
  }

  const totalValue = parts.reduce((sum, p) => sum + Number(p.stock_value || 0), 0)
  const lowCount = parts.filter((p) => p.low_stock).length

  const renderMove = (p) => move?.id !== p.id ? null : (
                <div ref={(el) => { if (el && el.offsetParent) moveRef.current = el }} className="mt-4 rounded-xl border border-amber-300 bg-amber-50/60 p-3 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-black">{L.adjust} · {p.name_ar}</p>
                    <button onClick={() => setMove(null)} className="shrink-0 text-xs font-semibold text-slate-500 dark:text-slate-400">{L.cancel}</button>
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    <label className="block">
                      <span className={labelClass}>{L.kindLabel}</span>
                      <select
                        className={`${inputClass} mt-1`}
                        value={moveForm.kind}
                        onChange={(e) => setMoveForm({ ...moveForm, kind: e.target.value })}
                      >
                        <option value="in">{L.kindIn}</option>
                        <option value="out">{L.kindOut}</option>
                        <option value="adjust">{L.kindAdjust}</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className={labelClass}>{L.quantity}</span>
                      <input
                        className={`${inputClass} mt-1`}
                        type="number"
                        min="1"
                        inputMode="numeric"
                        value={moveForm.quantity}
                        onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })}
                      />
                    </label>
                    <label className="block">
                      <span className={labelClass}>{L.reason}</span>
                      <input
                        className={`${inputClass} mt-1`}
                        placeholder={L.reasonPlaceholder}
                        value={moveForm.reason}
                        onChange={(e) => setMoveForm({ ...moveForm, reason: e.target.value })}
                      />
                    </label>
                  </div>

                  <p className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {L.currentBalance}: {p.stock_qty}
                    {moveForm.kind === 'adjust' && <> — {L.adjustHint}</>}
                  </p>

                  {formError && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{formError}</p>}
                  {moveNote && !formError && <p className="mt-2 text-sm text-emerald-600 dark:text-emerald-400">{moveNote}</p>}

                  <FormActions className="mt-3">
                    <button onClick={applyMove} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950">{L.apply}</button>
                    <button onClick={() => setMove(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold dark:border-slate-700">{L.cancel}</button>
                  </FormActions>

                  <div className="mt-4 border-t border-amber-200 pt-2 dark:border-amber-900">
                    <p className="text-xs font-black text-slate-600 dark:text-slate-300">{L.history}</p>
                    {history.state === 'loading' && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.historyLoading}</p>}
                    {history.state === 'error' && <p className="mt-1 text-xs text-red-700 dark:text-red-400">{L.error}</p>}
                    {history.state === 'ready' && history.rows.length === 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.noHistory}</p>}
                    {history.state === 'ready' && history.rows.length > 0 && (
                      <ul className="mt-1 divide-y divide-amber-100 dark:divide-amber-900">
                        {history.rows.map((m) => (
                          <li key={m.id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5 text-xs">
                            <span dir="ltr" className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{fmtWhen(m.created_at)}</span>
                            <span className={`rounded-full px-2 py-0.5 font-bold ${m.kind === 'in' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : m.kind === 'out' ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                              {kindText(m.kind)}
                            </span>
                            <span className="font-black">{m.kind === 'in' ? '+' : m.kind === 'out' ? '−' : '='}{m.quantity}</span>
                            <span className="min-w-0 flex-1 text-slate-600 dark:text-slate-300">{m.reason || '—'}</span>
                            {m.work_order_number && <span dir="ltr" className="font-mono text-[11px] text-slate-500 dark:text-slate-400">{m.work_order_number}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{L.title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{L.subtitle}</p>
        </div>
        <button onClick={openAdd} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-600">
          {L.add}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.totalValue}</p>
          <p className="text-2xl font-black">{totalValue.toLocaleString()} EGP</p>
        </div>
        <div className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.lowCount}</p>
          <p className={`text-2xl font-black ${lowCount ? 'text-red-700 dark:text-red-400' : ''}`}>{lowCount}</p>
        </div>
      </div>

      {showForm && (
        <form ref={formRef} onSubmit={submit} className="mt-4 grid scroll-mt-20 gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50/50 p-4 dark:border-amber-700 dark:bg-amber-950/20 sm:grid-cols-3">
          <div className="flex items-center justify-between gap-2 sm:col-span-3">
            <p className="text-base font-black">{editingId ? `${L.editTitle} · ${form.name_ar}` : L.newTitle}</p>
            <button type="button" onClick={closeForm} aria-label={L.close} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-300 text-lg font-bold dark:border-slate-700">×</button>
          </div>
          <input className={inputClass} placeholder={L.code} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          <input className={inputClass} placeholder={L.name} value={form.name_ar} onChange={(e) => setForm({ ...form, name_ar: e.target.value })} />
          <input className={inputClass} placeholder={L.unit} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
          <input className={inputClass} type="number" step="0.01" placeholder={L.cost} value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
          <input className={inputClass} type="number" step="0.01" placeholder={L.price} value={form.sale_price} onChange={(e) => setForm({ ...form, sale_price: e.target.value })} />
          {editingId ? (
            <div className="rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.stock}: </span>
              <b>{form.stock_qty}</b>
              <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">{L.stockLocked}</span>
            </div>
          ) : (
            <input className={inputClass} type="number" placeholder={L.stock} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} />
          )}
          <input className={inputClass} type="number" placeholder={L.reorder} value={form.reorder_level} onChange={(e) => setForm({ ...form, reorder_level: e.target.value })} />
          {addons.warranty && <input className={inputClass} type="number" min="0" aria-label="warranty" placeholder={document.documentElement.dir === 'ltr' ? 'Warranty (days)' : 'الضمان (يوم)'} title="warranty days" value={form.warranty_days} onChange={(e) => setForm({ ...form, warranty_days: e.target.value })} />}
          <input className={inputClass} placeholder={L.location} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
          {formError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-3">{formError}</p>}
          <FormActions className="sm:col-span-3">
            <button type="submit" className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600">{L.save}</button>
            <button type="button" onClick={closeForm} className="rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700">{L.cancel}</button>
            {editingId && <button type="button" disabled={busyDelete} onClick={removePart} className="ms-auto rounded-xl border border-red-400 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50 dark:border-red-800 dark:text-red-400">{L.del}</button>}
          </FormActions>
        </form>
      )}

      {partNote && !showForm && <p role="status" className="mt-4 rounded-xl bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">{partNote}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input className={`${inputClass} sm:w-72`} placeholder={L.search} value={search} onChange={(e) => setSearch(e.target.value)} />
        <button
          type="button"
          aria-pressed={lowOnly}
          onClick={() => setLowOnly(!lowOnly)}
          className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold ${lowOnly ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
        >
          {lowOnly ? '✓ ' : ''}{L.low}
        </button>
      </div>

      {state === 'error' && <p className="mt-4 text-sm text-red-700 dark:text-red-400">{L.error}</p>}
      {state === 'ready' && parts.length === 0 && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{L.empty}</p>}

            {state === 'ready' && parts.length > 0 && (
        <>
        <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 lg:block dark:border-slate-800">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 text-start">{L.name || 'Part'}</th>
                <th className="px-3 py-2.5 text-start">{L.stock}</th>
                <th className="px-3 py-2.5 text-start">{L.reorder}</th>
                <th className="px-3 py-2.5 text-start">{L.price}</th>
                <th className="px-3 py-2.5 text-start">{L.value}</th>
                <th className="px-3 py-2.5 text-start">{L.location}</th>
                <th className="px-3 py-2.5 text-end"></th>
              </tr>
            </thead>
            <tbody>
              {parts.map((p) => (
                <Fragment key={p.id}>
                  <tr className="border-t border-slate-100 align-middle dark:border-slate-800">
                    <td className="px-3 py-3">
                      <div className="font-black">{p.name_ar}</div>
                      <div dir="ltr" className="whitespace-nowrap text-start font-mono text-xs text-slate-500 dark:text-slate-400">{p.code}</div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <b className={p.low_stock ? 'text-red-700 dark:text-red-400' : ''}>{p.stock_qty}</b>
                      {p.low_stock && <span className="ms-2 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700 dark:bg-red-950 dark:text-red-300">{L.low}</span>}
                    </td>
                    <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{p.reorder_level}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{Number(p.sale_price).toLocaleString()}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{Number(p.stock_value).toLocaleString()}</td>
                    <td className="px-3 py-3">{p.location || '—'}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-nowrap items-center justify-end gap-1.5">
                        <button onClick={() => openMove(p)} className="min-h-9 whitespace-nowrap rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-bold text-orange-700 dark:border-amber-800 dark:text-amber-400">{L.adjust}</button>
                        <button onClick={() => openEdit(p)} className="min-h-9 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700">{L.edit}</button>
                      </div>
                    </td>
                  </tr>
                  {move?.id === p.id && (
                    <tr className="border-t border-slate-100 dark:border-slate-800">
                      <td colSpan={7} className="px-4 pb-4">{renderMove(p)}</td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 lg:hidden">
          {parts.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-base font-black leading-tight">{p.name_ar}</div>
                  <div dir="ltr" className="mt-1 inline-block whitespace-nowrap font-mono text-sm text-slate-500 dark:text-slate-400">{p.code}</div>
                </div>
                {p.low_stock && (
                  <span className="shrink-0 whitespace-nowrap rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700 dark:bg-red-950 dark:text-red-300">{L.low}</span>
                )}
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div>
                  <dt className={labelClass}>{L.stock}</dt>
                  <dd className={`mt-0.5 font-bold ${p.low_stock ? 'text-red-700 dark:text-red-400' : ''}`}>{p.stock_qty}</dd>
                </div>
                <div>
                  <dt className={labelClass}>{L.reorder}</dt>
                  <dd className="mt-0.5 text-slate-500 dark:text-slate-400">{p.reorder_level}</dd>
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
                <button onClick={() => openMove(p)} className="rounded-lg border border-amber-300 px-3 py-2 text-sm font-bold text-orange-700 dark:text-amber-400 dark:border-amber-800">{L.adjust}</button>
                <button onClick={() => openEdit(p)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700">{L.edit}</button>
              </div>

              {renderMove(p)}
            </div>
          ))}
        </div>
        </>
      )}

    </div>
  )
}
