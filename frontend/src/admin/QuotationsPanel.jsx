import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { formatDate } from '../utils/dates'
import { Num } from '../utils/bidi'
import { askConfirm } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { fmtMoney } from '../utils/money'
import { VehicleTag } from '../components/Plate'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    subtitle: 'مقايسة للعميل قبل بدء الشغل: أجرة وقطع غيار، والعميل يوافق أو يرفض كل بند لوحده.',
    newQuote: 'مقايسة جديدة',
    customer: 'العميل',
    pickCustomer: 'اختار العميل',
    vehicle: 'العربية',
    noVehicle: 'من غير عربية',
    create: 'إنشاء',
    cancel: 'إلغاء',
    all: 'الكل',
    empty: 'مفيش مقايسات',
    error: 'حصلت مشكلة، جرّب تاني',
    number: 'رقم المقايسة',
    status: 'الحالة',
    total: 'الإجمالي',
    approved: 'المعتمد',
    labor: 'الأجرة',
    parts: 'قطع الغيار',
    lines: 'البنود',
    addLabor: 'إضافة أجرة',
    addPart: 'إضافة قطعة غيار',
    description: 'الوصف',
    details: 'تفاصيل (اختياري)',
    qty: 'الكمية',
    price: 'سعر الوحدة',
    pickPart: 'اختار القطعة',
    stock: 'الرصيد',
    send: 'تحديد كمرسلة للعميل',
    sendHelp: 'مفيش إرسال تلقائي. بعد التحديد ابعت اللينك للعميل من زرار الواتساب.',
    whatsapp: 'إرسال واتساب',
    copyLink: 'نسخ لينك العميل',
    copied: 'اللينك اتنسخ',
    revise: 'نسخة جديدة للتعديل',
    reviseConfirm: 'هتتعمل نسخة جديدة مسودة، والنسخة دي هتبقى «قديمة». البنود اللي اتنفّذت بتفضل معتمدة، والباقي لازم العميل يوافق عليه من جديد. كمّل؟',
    apply: 'نفّذ البنود المعتمدة على أمر الشغل',
    applyConfirm: 'هتتضاف البنود المعتمدة بس على أمر الشغل، والقطع هتتصرف من المخزن. كمّل؟',
    applied: 'اتنفّذت على أمر الشغل',
    delete: 'حذف',
    deleteConfirm: 'حذف المقايسة المسودة نهائي ومتسجل في سجل المراجعة. كمّل؟',
    lineDelete: 'حذف البند',
    lockedHelp: 'المقايسة اتبعتت فمينفعش تتعدل. لو محتاج تغيير اعمل نسخة جديدة.',
    decision: 'قرار العميل',
    pending: 'في الانتظار',
    approve: 'موافق',
    reject: 'مرفوض',
    reopen: 'تراجع',
    via: 'العميل وافق إزاي؟',
    channels: { in_person: 'شخصيًا في المركز', phone: 'تليفون', whatsapp: 'واتساب' },
    note: 'ملاحظة (اختياري)',
    decidedOn: 'بتاريخ',
    workOrder: 'أمر الشغل',
    invoice: 'الفاتورة',
    version: 'نسخة',
    oldVersion: 'نسخة قديمة، للمراجعة بس',
    showOld: 'إظهار النسخ القديمة',
    recordDecision: 'سجّل قرار العميل',
    statuses: { draft: 'مسودة', sent: 'مرسلة للعميل', approved: 'معتمدة', partial: 'معتمدة جزئيًا', rejected: 'مرفوضة', superseded: 'نسخة قديمة' },
    kinds: { labor: 'أجرة', part: 'قطعة' },
    shareMsg: 'مقايسة',
    shareFrom: 'من وهدان موتورز. اتفضل شوف البنود ووافق أو ارفض كل بند:',
    noPhone: 'العميل مالوش رقم موبايل',
    fromQuote: 'من مقايسة',
    notes: 'ملاحظات للعميل',
  },
  en: {
    subtitle: 'A quotation before work starts: labour and parts, and the customer approves or rejects each line.',
    newQuote: 'New quotation',
    customer: 'Customer',
    pickCustomer: 'Pick the customer',
    vehicle: 'Vehicle',
    noVehicle: 'No vehicle',
    create: 'Create',
    cancel: 'Cancel',
    all: 'All',
    empty: 'No quotations',
    error: 'Something went wrong, try again',
    number: 'Quotation #',
    status: 'Status',
    total: 'Total',
    approved: 'Approved',
    labor: 'Labour',
    parts: 'Parts',
    lines: 'Lines',
    addLabor: 'Add labour',
    addPart: 'Add part',
    description: 'Description',
    details: 'Details (optional)',
    qty: 'Qty',
    price: 'Unit price',
    pickPart: 'Pick the part',
    stock: 'Stock',
    send: 'Mark as sent to customer',
    sendHelp: 'Nothing is sent automatically. After marking, send the link from the WhatsApp button.',
    whatsapp: 'Send on WhatsApp',
    copyLink: 'Copy customer link',
    copied: 'Link copied',
    revise: 'New version to edit',
    reviseConfirm: 'A new draft version is created and this one becomes "old". Lines already applied stay approved; the rest need the customer to approve again. Continue?',
    apply: 'Apply approved lines to the work order',
    applyConfirm: 'Only approved lines are added to the work order, and parts are issued from stock. Continue?',
    applied: 'Applied to the work order',
    delete: 'Delete',
    deleteConfirm: 'Deleting a draft is permanent and is written to the audit log. Continue?',
    lineDelete: 'Delete line',
    lockedHelp: 'This quotation was sent and cannot be edited. Create a new version to change it.',
    decision: 'Customer decision',
    pending: 'Waiting',
    approve: 'Approved',
    reject: 'Rejected',
    reopen: 'Undo',
    via: 'How did the customer approve?',
    channels: { in_person: 'In person', phone: 'Phone', whatsapp: 'WhatsApp' },
    note: 'Note (optional)',
    decidedOn: 'on',
    workOrder: 'Work order',
    invoice: 'Invoice',
    version: 'Version',
    oldVersion: 'Old version, view only',
    showOld: 'Show old versions',
    recordDecision: 'Record customer decision',
    statuses: { draft: 'Draft', sent: 'Sent to customer', approved: 'Approved', partial: 'Partly approved', rejected: 'Rejected', superseded: 'Old version' },
    kinds: { labor: 'Labour', part: 'Part' },
    shareMsg: 'Quotation',
    shareFrom: 'from Wahdan Motors. Please review each line and approve or reject it:',
    noPhone: 'Customer has no phone number',
    fromQuote: 'From quotation',
    notes: 'Notes for the customer',
  },
}

const STATUS_COLORS = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  sent: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  partial: 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  superseded: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
}
const DECISION_COLORS = {
  pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  rejected: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
}
const fmt = (v) => fmtMoney(v || 0)

export default function QuotationsPanel({ onOpenWorkOrder }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [quotes, setQuotes] = useState([])
  const [state, setState] = useState('loading')
  const [filter, setFilter] = useState('')
  const [showOld, setShowOld] = useState(false)
  const [selected, setSelected] = useState(null)
  const [customers, setCustomers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [parts, setParts] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ customer: '', vehicle: '' })
  const [laborForm, setLaborForm] = useState({ description: '', details: '', quantity: 1, unit_price: '' })
  const [partForm, setPartForm] = useState({ part: '', quantity: 1, unit_price: '' })
  const [decide, setDecide] = useState({ channel: 'phone', note: '' })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line

  const load = useCallback(() => {
    setState('loading')
    const q = []
    if (filter) q.push(`status=${filter}`)
    if (showOld) q.push('all=1')
    api
      .get(`/admin/quotations/${q.length ? `?${q.join('&')}` : ''}`)
      .then((res) => {
        setQuotes(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [filter, showOld])

  useEffect(() => {
    load()
  }, [load])
  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
    api.get('/admin/parts/').then((r) => setParts(r.data.filter((p) => p.is_active))).catch(() => {})
  }, [])
  useEffect(() => {
    if (!form.customer) {
      setVehicles([])
      return
    }
    api.get(`/admin/vehicles/?customer=${form.customer}`).then((r) => setVehicles(r.data)).catch(() => {})
  }, [form.customer])

  const fail = (err) => setNotice(apiErrorMessage(err, L.error))
  const refresh = (id = selected?.id) => {
    if (id) api.get(`/admin/quotations/${id}/`).then((r) => setSelected(r.data)).catch(() => {})
    load()
  }
  const open = (q) => {
    setNotice('')
    if (selected?.id === q.id) {
      setSelected(null)
      return
    }
    api.get(`/admin/quotations/${q.id}/`).then((r) => setSelected(r.data)).catch(() => {})
  }
  const act = async (fn) => {
    setNotice('')
    try {
      await fn()
    } catch (err) {
      fail(err)
    }
  }

  const createQuote = (e) => {
    e.preventDefault()
    if (!form.customer) return setNotice(L.pickCustomer)
    return act(async () => {
      const res = await api.post('/admin/quotations/', { customer: form.customer, vehicle: form.vehicle || null })
      setShowForm(false)
      setForm({ customer: '', vehicle: '' })
      load()
      setSelected(res.data)
    })
  }
  const addLabor = () =>
    act(async () => {
      await api.post(`/admin/quotations/${selected.id}/lines/`, { kind: 'labor', ...laborForm, unit_price: laborForm.unit_price || 0 })
      setLaborForm({ description: '', details: '', quantity: 1, unit_price: '' })
      refresh()
    })
  const addPart = () =>
    act(async () => {
      const body = { kind: 'part', part: partForm.part, quantity: partForm.quantity }
      if (partForm.unit_price !== '') body.unit_price = partForm.unit_price
      await api.post(`/admin/quotations/${selected.id}/lines/`, body)
      setPartForm({ part: '', quantity: 1, unit_price: '' })
      refresh()
    })
  const removeLine = (id) =>
    act(async () => {
      if (!await askConfirm(L.deleteConfirm)) return
      await api.delete(`/admin/quotations/${selected.id}/lines/${id}/`)
      refresh()
    })
  const send = () =>
    act(async () => {
      const res = await api.post(`/admin/quotations/${selected.id}/send/`)
      setSelected(res.data)
      load()
    })
  const setDecision = (line, decision) =>
    act(async () => {
      const res = await api.post(`/admin/quotations/${selected.id}/lines/${line.id}/decision/`, {
        decision,
        channel: decide.channel,
        note: decide.note,
      })
      setSelected(res.data)
      load()
    })
  const revise = () =>
    act(async () => {
      if (!await askConfirm(L.reviseConfirm)) return
      const res = await api.post(`/admin/quotations/${selected.id}/revise/`)
      setSelected(res.data)
      load()
    })
  const apply = () =>
    act(async () => {
      if (!await askConfirm(L.applyConfirm)) return
      const res = await api.post(`/admin/quotations/${selected.id}/apply/`)
      setSelected(res.data)
      setNotice(`${L.applied}: ${res.data.work_order_number}`, 'success')
      load()
    })
  const remove = () =>
    act(async () => {
      if (!await askConfirm(L.deleteConfirm)) return
      await api.delete(`/admin/quotations/${selected.id}/`)
      setSelected(null)
      load()
    })

  const link = (q) => `${window.location.origin}/quote/${q.public_token}`
  const share = (q) => {
    const digits = String(q.customer_phone || '').replace(/\D/g, '')
    if (!digits) return setNotice(L.noPhone)
    const intl = digits.startsWith('0') ? `20${digits.slice(1)}` : digits
    const text = [`${L.shareMsg} ${q.number} ${L.shareFrom}`, `${L.total}: ${fmt(q.total)} EGP`, link(q)].join('\n')
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
  }
  const copy = async (q) => {
    try {
      await navigator.clipboard.writeText(link(q))
      setNotice(L.copied, 'success')
    } catch {
      setNotice(link(q))
    }
  }

  const detail = (q) => {
    const draft = q.status === 'draft'
    const decidable = ['sent', 'approved', 'partial', 'rejected'].includes(q.status)
    return (
      <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
        {q.status === 'superseded' && <p className="mb-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-bold dark:bg-slate-800">{L.oldVersion}</p>}
        <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
          <span>{L.customer}: <b>{q.customer_name}</b></span>
          <span className="inline-flex items-center gap-2">{L.vehicle}: <VehicleTag label={q.vehicle_label} plate={q.vehicle_plate} /></span>
          {q.work_order_number && (
            <button onClick={() => onOpenWorkOrder?.(q.work_order)} className="font-bold text-plate-700 underline dark:text-signal-400">
              {L.workOrder}: {q.work_order_number}
            </button>
          )}
          {q.invoices.map((i) => <span key={i.id}>{L.invoice}: <b>{i.number}</b></span>)}
        </div>

        <h4 className="mt-4 text-sm font-extrabold">{L.lines}</h4>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-sm">
            <tbody>
              {q.lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 align-top dark:border-slate-800">
                  <td className="py-2 pe-2">
                    <span className="me-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs font-bold dark:bg-slate-800">{L.kinds[l.kind]}</span>
                    {l.description}
                    {l.details && <span className="block text-xs text-slate-500 dark:text-slate-400">{l.details}</span>}
                    {l.kind === 'part' && l.part_stock != null && <span className="block text-xs text-slate-500 dark:text-slate-400">{L.stock}: {l.part_stock}</span>}
                  </td>
                  <td className="py-2 text-center"><Num>{Number(l.quantity)}</Num></td>
                  <td className="py-2 text-end"><Num>{fmt(l.unit_price)}</Num></td>
                  <td className="py-2 text-end font-bold"><Num>{fmt(l.total)}</Num></td>
                  <td className="py-2 ps-3 text-start">
                    <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${DECISION_COLORS[l.decision]}`}>
                      {{ pending: L.pending, approved: L.approve, rejected: L.reject }[l.decision]}
                    </span>
                    {l.decided_at && (
                      <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                        {L.decidedOn} {formatDate(l.decided_at, isAr)}
                        {l.decided_via && ` · ${l.decided_via === 'link' ? (isAr ? 'من اللينك' : 'via link') : L.channels[l.decided_via]}`}
                      </span>
                    )}
                    {l.decision_note && <span className="block text-xs text-slate-500 dark:text-slate-400">{l.decision_note}</span>}
                    {decidable && !l.consumed && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {l.decision !== 'approved' && <button onClick={() => setDecision(l, 'approved')} className="min-h-8 rounded-lg bg-emerald-700 px-2 text-xs font-bold text-white">{L.approve}</button>}
                        {l.decision !== 'rejected' && <button onClick={() => setDecision(l, 'rejected')} className="min-h-8 rounded-lg bg-red-700 px-2 text-xs font-bold text-white">{L.reject}</button>}
                        {l.decision !== 'pending' && <button onClick={() => setDecision(l, 'pending')} className="min-h-8 rounded-lg border border-slate-300 px-2 text-xs font-bold dark:border-slate-700">{L.reopen}</button>}
                      </span>
                    )}
                    {l.consumed && <span className="mt-1 block text-xs font-bold text-emerald-700 dark:text-emerald-400">✓ {L.applied}</span>}
                  </td>
                  <td className="py-2 text-end">
                    {draft && !l.consumed && <button onClick={() => removeLine(l.id)} className="text-xs text-red-700 dark:text-red-400">{L.lineDelete}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {decidable && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
            <p className="mb-2 text-xs font-bold">{L.recordDecision}</p>
            <div className="flex flex-wrap gap-2">
              <select aria-label={L.via} className={`${inputClass} sm:w-52`} value={decide.channel} onChange={(e) => setDecide({ ...decide, channel: e.target.value })}>
                {Object.entries(L.channels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input className={`${inputClass} sm:w-72`} placeholder={L.note} value={decide.note} onChange={(e) => setDecide({ ...decide, note: e.target.value })} />
            </div>
          </div>
        )}

        {draft ? (
          <div className="mt-4 grid gap-3">
            <div className="flex flex-wrap gap-2">
              <input className={`${inputClass} sm:w-56`} placeholder={L.description} value={laborForm.description} onChange={(e) => setLaborForm({ ...laborForm, description: e.target.value })} />
              <input className={`${inputClass} sm:w-56`} placeholder={L.details} value={laborForm.details} onChange={(e) => setLaborForm({ ...laborForm, details: e.target.value })} />
              <input aria-label={L.qty} className={`${inputClass} w-24`} type="number" step="0.5" min="0" value={laborForm.quantity} onChange={(e) => setLaborForm({ ...laborForm, quantity: e.target.value })} />
              <input aria-label={L.price} className={`${inputClass} w-28`} type="number" min="0" placeholder={L.price} value={laborForm.unit_price} onChange={(e) => setLaborForm({ ...laborForm, unit_price: e.target.value })} />
              <button onClick={addLabor} className="min-h-10 rounded-xl bg-plate-700 px-4 py-2 text-xs font-bold text-white dark:bg-band dark:text-slate-950">{L.addLabor}</button>
            </div>
            <div className="flex flex-wrap gap-2">
              <select aria-label={L.pickPart} className={`${inputClass} sm:w-72`} value={partForm.part} onChange={(e) => setPartForm({ ...partForm, part: e.target.value })}>
                <option value="">{L.pickPart}</option>
                {parts.map((p) => <option key={p.id} value={p.id}>{p.name_ar} — {L.stock} {p.stock_qty} — {fmt(p.sale_price)}</option>)}
              </select>
              <input aria-label={L.qty} className={`${inputClass} w-24`} type="number" min="1" value={partForm.quantity} onChange={(e) => setPartForm({ ...partForm, quantity: e.target.value })} />
              <input aria-label={L.price} className={`${inputClass} w-28`} type="number" min="0" placeholder={L.price} value={partForm.unit_price} onChange={(e) => setPartForm({ ...partForm, unit_price: e.target.value })} />
              <button onClick={addPart} className="min-h-10 rounded-xl bg-plate-700 px-4 py-2 text-xs font-bold text-white dark:bg-band dark:text-slate-950">{L.addPart}</button>
            </div>
          </div>
        ) : (
          q.status !== 'superseded' && <p className="mt-3 text-xs font-semibold text-slate-500 dark:text-slate-400">{L.lockedHelp}</p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
          <div className="flex flex-wrap gap-4">
            <span>{L.labor}: <b><Num>{fmt(q.labor_total)}</Num></b></span>
            <span>{L.parts}: <b><Num>{fmt(q.parts_total)}</Num></b></span>
            <span className="text-base">{L.total}: <b><Num>{fmt(q.total)} EGP</Num></b></span>
            <span>{L.approved}: <b className="text-emerald-700 dark:text-emerald-400"><Num>{fmt(q.approved_total)}</Num></b></span>
          </div>
          <div className="flex flex-wrap gap-2">
            {draft && <button onClick={send} className="min-h-10 rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white">{L.send}</button>}
            {q.status !== 'draft' && q.status !== 'superseded' && (
              <>
                <button onClick={() => share(q)} className="min-h-10 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white">{L.whatsapp}</button>
                <button onClick={() => copy(q)} className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.copyLink}</button>
                {q.unapplied_approved > 0 && <button onClick={apply} className="min-h-10 rounded-lg bg-signal-500 px-4 py-2 text-xs font-bold text-white">{L.apply} ({q.unapplied_approved})</button>}
                <button onClick={revise} className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.revise}</button>
              </>
            )}
            {draft && <button onClick={remove} className="min-h-10 rounded-xl border border-red-300 px-4 py-2 text-xs font-bold text-red-700 dark:text-red-400">{L.delete}</button>}
          </div>
        </div>
        {draft && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{L.sendHelp}</p>}
      </div>
    )
  }

  const filters = ['draft', 'sent', 'partial', 'approved', 'rejected']
  return (
    <div className="mt-6">
      <p className="text-sm text-slate-600 dark:text-slate-300">{L.subtitle}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setFilter('')} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${!filter ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 dark:border-slate-700'}`}>{L.all}</button>
        {filters.map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${filter === f ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 dark:border-slate-700'}`}>{L.statuses[f]}</button>
        ))}
        <label className="flex min-h-10 items-center gap-1 text-xs font-semibold">
          <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> {L.showOld}
        </label>
        <button onClick={() => { setShowForm(true); setNotice('') }} className="min-h-10 rounded-lg bg-signal-500 px-4 text-xs font-bold text-white hover:bg-signal-600 ms-auto">{L.newQuote}</button>
      </div>

      <Drawer
        open={showForm}
        onClose={() => setShowForm(false)}
        title={L.newQuote}
        onSubmit={createQuote}
        footer={
          <>
            <button type="submit" className={drawerBtn.primary}>{L.create}</button>
            <button type="button" onClick={() => setShowForm(false)} className={drawerBtn.secondary}>{L.cancel}</button>
          </>
        }
      >
        <div className="grid gap-4">
          <Field label={L.customer} required>
            <select className={fieldClass} value={form.customer} onChange={(e) => setForm({ customer: e.target.value, vehicle: '' })}>
              <option value="">{L.pickCustomer}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={L.vehicle}>
            <select className={fieldClass} value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
              <option value="">{L.noVehicle}</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </Field>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {isAr ? 'بعد الإنشاء هتضيف البنود (أجرة وقطع غيار) وتبعت اللينك للعميل يوافق عليها.' : 'After creating it you add the lines (labour and parts) and send the link for the customer to approve.'}
          </p>
        </div>
      </Drawer>

      {state === 'loading' && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">...</p>}
      {state === 'error' && <p className="mt-6 text-sm text-red-700 dark:text-red-400">{L.error}</p>}
      {state === 'ready' && quotes.length === 0 && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.empty}</p>}

      <div className="mt-4 grid gap-3">
        {quotes.map((q) => (
          <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <button onClick={() => open(q)} className="flex w-full flex-wrap items-center justify-between gap-2 text-start">
              <span className="font-extrabold">{q.label}</span>
              <span className="inline-flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-300">{q.customer_name}{q.vehicle_label && <VehicleTag label={q.vehicle_label} plate={q.vehicle_plate} />}</span>
              <span className="text-sm font-bold"><Num>{fmt(q.total)} EGP</Num></span>
              <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${STATUS_COLORS[q.status]}`}>{L.statuses[q.status]}</span>
            </button>
            {selected?.id === q.id && detail(selected)}
          </div>
        ))}
      </div>
    </div>
  )
}
