import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { workOrderStatusText } from '../utils/statusLabels'
import { apiErrorMessage } from '../utils/apiErrors'
import api from '../api/client'
import WorkOrderTasks from './WorkOrderTasks'
import WorkOrderProfit from './WorkOrderProfit'
import WorkOrderWarranty from './WorkOrderWarranty'
import { useAddons } from './addons'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { Num } from '../utils/bidi'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const STATUS_COLORS = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  open: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  in_progress: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  waiting_parts: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300',
  done: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  delivered: 'bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
}

const T = {
  ar: {
    title: 'أوامر الشغل',
    subtitle: 'كل عربية داخلة الورشة ليها أمر شغل: الشكوى، الأجرة، قطع الغيار، والفاتورة.',
    newOrder: 'أمر شغل جديد',
    cancel: 'إلغاء',
    number: 'رقم الأمر',
    customer: 'العميل',
    vehicle: 'العربية',
    status: 'الحالة',
    technician: 'الفني',
    complaint: 'شكوى العميل',
    diagnosis: 'التشخيص',
    mileage: 'العداد (كم)',
    total: 'الإجمالي',
    none: 'كل الحالات',
    filters: {
      open: 'المفتوحة',
      in_progress: 'شغال عليها',
      waiting_parts: 'مستني قطع غيار',
      done: 'خلصان',
      delivered: 'اتسلم',
    },
    // أسماء الحالات زي ما بتظهر في الشاشة (مش أسماء الفلاتر)
    returned: 'مرتجعة للمخزن',
    statusLabels: {
      draft: 'مسودة',
      open: 'مفتوح',
      in_progress: 'جاري العمل',
      waiting_parts: 'بانتظار قطع غيار',
      done: 'تم العمل',
      delivered: 'تم التسليم',
      cancelled: 'ملغي',
    },
    active: 'اللي في الورشة',
    openOnly: 'المفتوحة فقط',
    save: 'حفظ',
    saving: 'بيتحفظ...',
    empty: 'مفيش أوامر شغل بالفلتر ده',
    pickCustomer: 'اختار العميل',
    pickVehicle: 'اختار العربية',
    noVehicle: 'من غير عربية محددة',
    items: 'بنود الأجرة',
    addItem: 'إضافة بند',
    description: 'الوصف',
    qty: 'الكمية',
    price: 'سعر الوحدة',
    parts: 'قطع الغيار المصروفة',
    addPart: 'صرف قطعة',
    part: 'القطعة',
    stock: 'المتاح',
    labor: 'أجرة',
    partsTotal: 'قطع غيار',
    subtotal: 'قبل الضريبة',
    tax: 'ضريبة %',
    grand: 'الإجمالي',
    discount: 'خصم',
    makeInvoice: 'إنشاء فاتورة',
    invoiced: 'الفاتورة',
    details: 'تفاصيل',
    close: 'إغلاق',
    delete: 'حذف',
    required: 'العميل والشكوى مطلوبين',
    vehicleRequired: 'اختار العربية بتاعة العميل',
    error: 'حصلت مشكلة، جرّب تاني',
    add: 'إضافة',
    invoiceDone: 'الفاتورة اتعملت',
    notes: 'ملاحظات داخلية',
  },
  en: {
    title: 'Work orders',
    subtitle: 'Every car in the workshop gets a job card: complaint, labour, parts and invoice.',
    newOrder: 'New work order',
    cancel: 'Cancel',
    number: 'Order #',
    customer: 'Customer',
    vehicle: 'Car',
    status: 'Status',
    technician: 'Technician',
    complaint: 'Customer complaint',
    diagnosis: 'Diagnosis',
    mileage: 'Mileage (km)',
    total: 'Total',
    none: 'All statuses',
    filters: {
      open: 'Open',
      in_progress: 'In progress',
      waiting_parts: 'Waiting for parts',
      done: 'Done',
      delivered: 'Delivered',
    },
    returned: 'Returned to stock',
    statusLabels: {
      draft: 'Draft',
      open: 'Open',
      in_progress: 'In progress',
      waiting_parts: 'Waiting for parts',
      done: 'Done',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    },
    active: 'In the workshop',
    openOnly: 'Open only',
    save: 'Save',
    saving: 'Saving...',
    empty: 'No work orders match this filter',
    pickCustomer: 'Pick the customer',
    pickVehicle: 'Pick the car',
    noVehicle: 'No specific car',
    items: 'Labour lines',
    addItem: 'Add line',
    description: 'Description',
    qty: 'Qty',
    price: 'Unit price',
    parts: 'Parts used',
    addPart: 'Use a part',
    part: 'Part',
    stock: 'In stock',
    labor: 'Labour',
    partsTotal: 'Parts',
    subtotal: 'Subtotal',
    tax: 'Tax %',
    grand: 'Total',
    discount: 'Discount',
    makeInvoice: 'Create invoice',
    invoiced: 'Invoice',
    details: 'Details',
    close: 'Close',
    delete: 'Delete',
    required: 'Customer and complaint are required',
    vehicleRequired: 'Pick the customer car',
    error: 'Something went wrong, try again',
    add: 'Add',
    invoiceDone: 'Invoice created',
    notes: 'Internal notes',
  },
}

export default function WorkOrdersPanel({ openId = null, isAdmin = false }) {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const isAr = i18n.language === 'ar'
  const isArQ = i18n.language === 'ar'
  const { addons } = useAddons()
  const [orders, setOrders] = useState([])
  const [state, setState] = useState('loading')
  const [filter, setFilter] = useState('active')
  const [customers, setCustomers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [parts, setParts] = useState([])
  const [selected, setSelectedState] = useState(null)
  // the id the user last asked for: a response for any other id is stale and is dropped
  const wantedId = useRef(null)
  const setSelected = (o) => { wantedId.current = o ? o.id : null; setSelectedState(o) }
  const showOrder = (data) => { if (wantedId.current === data.id) setSelectedState(data) }
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ customer: '', vehicle: '', technician_ref: '', mileage_in: '', complaint: '' })
  const [techList, setTechList] = useState([])
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)
  const [itemForm, setItemForm] = useState({ description: '', quantity: 1, unit_price: '', warranty_days: '' })
  const [partForm, setPartForm] = useState({ part: '', quantity: 1, supplied: false })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line

  const load = useCallback(() => {
    setState('loading')
    const q = filter === 'active' ? '?open=1' : filter === 'all' ? '' : `?status=${filter}`
    api
      .get(`/admin/work-orders/${q}`)
      .then((res) => {
        setOrders(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [filter])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
    api.get('/admin/vehicles/').then((r) => setVehicles(r.data)).catch(() => {})
    api.get('/admin/parts/').then((r) => setParts(r.data)).catch(() => {})
    api.get('/admin/technicians/?status=active').then((r) => setTechList(r.data)).catch(() => {})
  }, [])

  const refreshSelected = (id) => {
    api.get(`/admin/work-orders/${id}/`).then((r) => showOrder(r.data)).catch(() => {})
    load()
  }

  useEffect(() => {
    if (openId) { wantedId.current = Number(openId); refreshSelected(openId) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId])

  const createOrder = async (e) => {
    e.preventDefault()
    if (!form.customer || !form.complaint.trim()) {
      setFormError(L.required)
      return
    }
    if (!form.vehicle && customerVehicles.length > 0) {
      setFormError(L.vehicleRequired)
      return
    }
    setSaving(true)
    setFormError('')
    try {
      const payload = {
        customer: form.customer,
        vehicle: form.vehicle || null,
        ...(form.technician_ref ? { technician_ref: Number(form.technician_ref) } : {}),
        mileage_in: form.mileage_in || null,
        complaint: form.complaint,
        status: 'open',
      }
      const res = await api.post('/admin/work-orders/', payload)
      setShowForm(false)
      setForm({ customer: '', vehicle: '', technician_ref: '', mileage_in: '', complaint: '' })
      load()
      setSelected(res.data)
    } catch {
      setFormError(L.error)
    } finally {
      setSaving(false)
    }
  }

  const toggleOrder = (o) => {
    if (wantedId.current === o.id) { setSelected(null); return }
    setSelected(o)
    refreshSelected(o.id)
  }

  const patch = async (data) => {
    if (!selected) return
    try {
      const res = await api.patch(`/admin/work-orders/${selected.id}/`, data)
      showOrder(res.data)
      load()
      if (data.status) setNotice(i18n.language === 'ar' ? `الحالة اتغيّرت: ${L.statusLabels?.[data.status] || data.status}` : `Status changed: ${L.statusLabels?.[data.status] || data.status}`, 'success')
    } catch (err) {
      const d = err?.response?.data
      const msg = Array.isArray(d?.status) ? d.status[0] : null
      setNotice(msg || d?.detail || apiErrorMessage(err, L.error))
    }
  }

  const addItem = async () => {
    if (!itemForm.description.trim()) return
    try {
      await api.post(`/admin/work-orders/${selected.id}/items/`, {
        work_order: selected.id,
        description: itemForm.description,
        quantity: itemForm.quantity,
        unit_price: itemForm.unit_price || 0,
        warranty_days: itemForm.warranty_days || 0,
      })
      setItemForm({ description: '', quantity: 1, unit_price: '', warranty_days: '' })
      refreshSelected(selected.id)
    } catch (err) {
      setNotice(apiErrorMessage(err, L.error))
    }
  }

  const removeItem = async (itemId) => {
    if (!await askConfirm(i18n.language === 'ar' ? 'متأكد إنك عاوز تحذف البند ده؟ هيتحذف نهائي وهيتسجل في سجل المراجعة.' : 'Delete this line? It is permanent and is written to the audit log.')) return
    await api.delete(`/admin/work-orders/${selected.id}/items/${itemId}/`).catch((err) => setNotice(apiErrorMessage(err, L.error)))
    refreshSelected(selected.id)
  }

  const addPart = async () => {
    if (!partForm.part) return
    try {
      await api.post(`/admin/work-orders/${selected.id}/parts/`, {
        work_order: selected.id,
        part: partForm.part,
        quantity: partForm.quantity,
        customer_supplied: partForm.supplied,
        ...(partForm.warranty !== '' && partForm.warranty != null ? { warranty_days: partForm.warranty } : {}),
        ...(partForm.supplied ? { unit_price: partForm.price || 0 } : {}),
      })
      setPartForm({ part: '', quantity: 1, supplied: false, price: '', warranty: '' })
      refreshSelected(selected.id)
      api.get('/admin/parts/').then((r) => setParts(r.data)).catch(() => {})
    } catch (err) {
      const detail = err?.response?.data?.quantity?.[0] || apiErrorMessage(err, L.error)
      setNotice(detail)
    }
  }

  const removePart = async (usageId) => {
    if (!await askConfirm(i18n.language === 'ar' ? 'متأكد إنك عاوز تشيل القطعة دي من أمر الشغل؟ هترجع للمخزن.' : 'Remove this part from the work order? It goes back to stock.')) return
    await api.delete(`/admin/work-orders/${selected.id}/parts/${usageId}/`).catch((err) => setNotice(apiErrorMessage(err, L.error)))
    refreshSelected(selected.id)
    api.get('/admin/parts/').then((r) => setParts(r.data)).catch(() => {})
  }

  const makeInvoice = async () => {
    try {
      const res = await api.post(`/admin/work-orders/${selected.id}/invoice/`)
      setNotice(`${L.invoiceDone}: ${res.data.number}`, 'success')
      refreshSelected(selected.id)
    } catch (err) {
      setNotice(err?.response?.data?.detail || L.error)
    }
  }

  const customerVehicles = vehicles.filter((v) => String(v.customer) === String(form.customer))

  const pickCustomer = (id) => {
    const mine = vehicles.filter((v) => String(v.customer) === String(id))
    setForm({ ...form, customer: id, vehicle: mine.length === 1 ? String(mine[0].id) : '' })
  }

  const AL = i18n.language === 'ar' ? 'إجراء' : 'Actions'
  const renderDetail = (o) => (
      selected?.id === o.id && (
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.status}</label>
              <select className={inputClass} value={selected.status} onChange={(e) => patch({ status: e.target.value })}>
                {[selected.status, ...(selected.allowed_next || [])].map((s) => (
                  <option key={s} value={s}>{L.statusLabels?.[s] || L.filters?.[s] || s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.complaint}</label>
              <textarea
                className={inputClass}
                rows={2}
                defaultValue={selected.complaint}
                onBlur={(e) => e.target.value !== selected.complaint && patch({ complaint: e.target.value })}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.diagnosis}</label>
              <textarea
                className={inputClass}
                rows={2}
                defaultValue={selected.diagnosis}
                onBlur={(e) => e.target.value !== selected.diagnosis && patch({ diagnosis: e.target.value })}
              />
            </div>
          </div>

          <h4 className="mt-5 text-sm font-black">{L.items}</h4>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
            <tbody>
              {selected.items.map((it) => (
                <tr key={it.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5">{it.description}</td>
                  <td className="py-1.5 text-center">{Number(it.quantity)}</td>
                  <td className="py-1.5 text-end"><Num>{Number(it.unit_price).toLocaleString()}</Num></td>
                  <td className="py-1.5 text-end font-bold"><Num>{Number(it.total).toLocaleString()}</Num></td>
                  <td className="py-1.5 text-end">
                    <button onClick={() => removeItem(it.id)} className="text-xs text-red-700 dark:text-red-400">{L.delete}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="mt-2 flex flex-wrap gap-2">
            <input className={`${inputClass} sm:w-64`} placeholder={L.description} value={itemForm.description} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} />
            <input className={`${inputClass} w-24`} type="number" step="0.5" value={itemForm.quantity} onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })} />
            <input className={`${inputClass} w-28`} type="number" placeholder={L.price} value={itemForm.unit_price} onChange={(e) => setItemForm({ ...itemForm, unit_price: e.target.value })} />
            {addons.warranty && (
<input className={`${inputClass} w-28`} type="number" min="0" aria-label="warranty-days" placeholder={i18n.language === 'ar' ? 'ضمان (يوم)' : 'Warranty (days)'} value={itemForm.warranty_days} onChange={(e) => setItemForm({ ...itemForm, warranty_days: e.target.value })} />
            )}
            <button onClick={addItem} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">{L.addItem}</button>
          </div>

          <h4 className="mt-5 text-sm font-black">{L.parts}</h4>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
            <tbody>
              {selected.part_usages.map((u) => (
                <tr key={u.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5">
                    {u.part_name}
                    {u.customer_supplied && (
                      <span className="ms-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                        {i18n.language === 'ar' ? 'من العميل' : 'Customer part'}
                      </span>
                    )}
                    {u.returned_at && (
                      <span className="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {L.returned}
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 text-center">{u.quantity}</td>
                  <td className="py-1.5 text-end"><Num>{Number(u.unit_price).toLocaleString()}</Num></td>
                  <td className="py-1.5 text-end font-bold"><Num>{Number(u.total).toLocaleString()}</Num></td>
                  <td className="py-1.5 text-end">
                    <button onClick={() => removePart(u.id)} className="text-xs text-red-700 dark:text-red-400">{L.delete}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="mt-2 flex flex-wrap gap-2">
            <select className={`${inputClass} sm:w-72`} value={partForm.part} onChange={(e) => setPartForm({ ...partForm, part: e.target.value })}>
              <option value="">{L.part}</option>
              {parts.map((p) => (
                <option key={p.id} value={p.id}>{p.name_ar} — {L.stock} {p.stock_qty}</option>
              ))}
            </select>
            <input className={`${inputClass} w-24`} type="number" min="1" value={partForm.quantity} onChange={(e) => setPartForm({ ...partForm, quantity: e.target.value })} />
            <label className="flex items-center gap-1 text-xs font-bold">
              <input type="checkbox" checked={partForm.supplied} onChange={(e) => setPartForm({ ...partForm, supplied: e.target.checked })} />
              {i18n.language === 'ar' ? 'القطعة من العميل (مش بتتخصم من المخزن)' : 'Customer-supplied (no stock deduction)'}
            </label>
            {addons.warranty && !partForm.supplied && (
              <input className={`${inputClass} w-28`} type="number" min="0" aria-label="part-warranty" placeholder={i18n.language === 'ar' ? 'ضمان (يوم)' : 'Warranty (days)'} value={partForm.warranty ?? ''} onChange={(e) => setPartForm({ ...partForm, warranty: e.target.value })} />
            )}
            {partForm.supplied && (
              <input className={`${inputClass} w-28`} type="number" min="0" placeholder={i18n.language === 'ar' ? 'سعر التركيب' : 'Fitting price'} value={partForm.price || ''} onChange={(e) => setPartForm({ ...partForm, price: e.target.value })} />
            )}
            <button onClick={addPart} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">{L.addPart}</button>
          </div>

          {addons.quotations && selected.quotation && (
            <p className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">
              {isArQ ? 'المقايسة' : 'Quotation'}: {selected.quotation.label} · {selected.quotation.status_label}
              {' · '}
              {isArQ ? 'أي شغل أو قطع زيادة لازم يعدّي من المقايسة بموافقة العميل.' : 'Extra labour or parts must go through the quotation with customer approval.'}
            </p>
          )}
          {addons.inspections && selected.inspections?.length > 0 && (
            <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-xs font-bold text-violet-900 dark:bg-violet-950 dark:text-violet-200">
              {isArQ ? 'الفحوصات' : 'Inspections'}: {selected.inspections.map((i) => `${i.number} (${i.stage_label} · ${i.status_label})`).join(' · ')}
            </p>
          )}
          {isAdmin && addons.accounting && <WorkOrderProfit order={selected} />}
          {addons.warranty && <WorkOrderWarranty order={selected} isAdmin={isAdmin} onChanged={() => refreshSelected(selected.id)} />}
          {addons.technicians && <WorkOrderTasks order={selected} isAdmin={isAdmin} onChanged={() => refreshSelected(selected.id)} />}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
            <div className="flex flex-wrap gap-4">
              <span>{L.labor}: <b><Num>{Number(selected.labor_total).toLocaleString()}</Num></b></span>
              <span>{L.partsTotal}: <b><Num>{Number(selected.parts_total).toLocaleString()}</Num></b></span>
              <span>{L.subtotal}: <b><Num>{Number(selected.subtotal).toLocaleString()}</Num></b></span>
              <span className="text-base">{L.grand}: <b><Num><Num>{Number(selected.total).toLocaleString()}</Num> EGP</Num></b></span>
            </div>
            <button onClick={makeInvoice} className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">
              {selected.invoice_count > 0 ? `${L.invoiced} ✓` : L.makeInvoice}
            </button>
          </div>
        </div>
      )
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{L.title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{L.subtitle}</p>
        </div>
        <button
          onClick={() => setShowForm((v) => !v)}
          className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-600"
        >
          {L.newOrder}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createOrder} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-2">
          <select className={inputClass} value={form.customer} onChange={(e) => pickCustomer(e.target.value)}>
            <option value="">{L.pickCustomer}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.phone}</option>
            ))}
          </select>
          <select className={inputClass} value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
            <option value="">{L.noVehicle}</option>
            {customerVehicles.map((v) => (
              <option key={v.id} value={v.id}>{v.label}</option>
            ))}
          </select>
          <select aria-label={L.technician} className={inputClass} value={form.technician_ref} onChange={(e) => setForm({ ...form, technician_ref: e.target.value })}>
            <option value="">{L.technician}</option>
            {techList.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input className={inputClass} type="number" placeholder={L.mileage} value={form.mileage_in} onChange={(e) => setForm({ ...form, mileage_in: e.target.value })} />
          <textarea className={`${inputClass} sm:col-span-2`} rows={2} placeholder={L.complaint} value={form.complaint} onChange={(e) => setForm({ ...form, complaint: e.target.value })} />
          {formError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-2">{formError}</p>}
          <FormActions className="sm:col-span-2">
            <button type="submit" disabled={saving} className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60">
              {saving ? L.saving : L.save}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700">
              {L.cancel}
            </button>
          </FormActions>
        </form>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {['active', 'open', 'all', 'in_progress', 'waiting_parts', 'done', 'delivered'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold ${filter === f ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {f === 'active' ? L.active : f === 'open' ? L.openOnly : f === 'all' ? L.none : (L.filters?.[f] || f)}
          </button>
        ))}
      </div>

      {state === 'loading' && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">...</p>}
      {state === 'error' && <p className="mt-6 text-sm text-red-700 dark:text-red-400">{L.error}</p>}
      {state === 'ready' && orders.length === 0 && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.empty}</p>}

      <div className="mt-4 grid gap-2 lg:hidden">
        {orders.map((o) => (
          <div key={o.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-black">{o.number}</span>
                <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                <span className="font-semibold">{o.customer_name}</span>
                <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                <bdi dir={i18n.language === 'ar' ? 'rtl' : 'ltr'} className="inline-block whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">{o.vehicle_label || '—'}</bdi>
                {o.technician && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">({o.technician})</span>}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[o.status] || ''}`}>{workOrderStatusText(o, i18n.language)}</span>
                <span className="text-sm font-bold"><Num><Num>{Number(o.total).toLocaleString()}</Num> EGP</Num></span>
                <button
                  onClick={() => { setNotice(''); toggleOrder(o) }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                >
                  {selected?.id === o.id ? L.close : L.details}
                </button>
              </div>
            </div>

            {renderDetail(o)}
          </div>
        ))}
      </div>

      <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 lg:block dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2.5 text-start">{L.number}</th>
              <th className="px-3 py-2.5 text-start">{L.customer}</th>
              <th className="px-3 py-2.5 text-start">{L.vehicle}</th>
              <th className="px-3 py-2.5 text-start">{L.technician}</th>
              <th className="px-3 py-2.5 text-start">{L.status}</th>
              <th className="px-3 py-2.5 text-start">{L.total}</th>
              <th className="px-3 py-2.5 text-start">{AL}</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <Fragment key={o.id}>
                <tr className="border-t border-slate-100 align-middle dark:border-slate-800">
                  <td className="px-3 py-3 font-black">{o.number}</td>
                  <td className="px-3 py-3 font-semibold">{o.customer_name}</td>
                  <td className="px-3 py-3"><bdi dir={i18n.language === 'ar' ? 'rtl' : 'ltr'} className="whitespace-nowrap text-slate-600 dark:text-slate-300">{o.vehicle_label || '—'}</bdi></td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{o.technician || '—'}</td>
                  <td className="px-3 py-3"><span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[o.status] || ''}`}>{workOrderStatusText(o, i18n.language)}</span></td>
                  <td className="px-3 py-3 font-bold whitespace-nowrap"><Num><Num>{Number(o.total).toLocaleString()}</Num> EGP</Num></td>
                  <td className="px-3 py-3 text-end">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        onClick={() => { setNotice(''); toggleOrder(o) }}
                        className="min-h-9 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                      >
                        {selected?.id === o.id ? L.close : L.details}
                      </button>
                    </div>
                  </td>
                </tr>
                {selected?.id === o.id && (
                  <tr className="bg-slate-50/60 dark:bg-slate-900/40"><td colSpan={7} className="px-4 pb-4">{renderDetail(o)}</td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
