import { Fragment, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    title: 'الفواتير',
    subtitle: 'فواتير أوامر الشغل، المدفوع والمتبقي، وتسجيل الدفعات.',
    number: 'رقم الفاتورة',
    customer: 'العميل',
    order: 'أمر الشغل',
    issued: 'تاريخ الإصدار',
    status: 'الحالة',
    total: 'الإجمالي',
    paid: 'المدفوع',
    balance: 'المتبقي',
    all: 'الكل',
    lines: 'بنود الفاتورة',
    addLine: 'إضافة بند',
    description: 'الوصف',
    qty: 'الكمية',
    price: 'سعر الوحدة',
    pay: 'تسجيل دفع',
    payAmount: 'المبلغ',
    markSent: 'تحديد كمرسلة',
    close: 'إغلاق',
    details: 'تفاصيل',
    empty: 'مفيش فواتير',
    error: 'حصلت مشكلة، جرّب تاني',
    subtotal: 'قبل الضريبة',
    tax: 'الضريبة',
    discount: 'خصم',
    delete: 'حذف',
    paidDone: 'تم تسجيل الدفع',
    newInvoice: 'فاتورة جديدة',
    pickCustomer: 'اختار العميل',
    save: 'حفظ',
    cancel: 'إلغاء',
    required: 'العميل مطلوب',
    filters: { draft: 'مسودة', sent: 'مرسلة', paid: 'مدفوعة', void: 'ملغية' },
    print: 'عرض وطباعة',
    share: 'إرسال واتساب',
    shareMsg: 'فاتورة',
    shareMsgFrom: 'من وهدان موتورز',
    shareTotal: 'الإجمالي',
    shareDue: 'المتبقي',
    shareNoPhone: 'العميل مالوش رقم موبايل',
  },
  en: {
    title: 'Invoices',
    subtitle: 'Work-order invoices, paid and outstanding balances, payment recording.',
    number: 'Invoice #',
    customer: 'Customer',
    order: 'Work order',
    issued: 'Issued',
    status: 'Status',
    total: 'Total',
    paid: 'Paid',
    balance: 'Balance',
    all: 'All',
    lines: 'Invoice lines',
    addLine: 'Add line',
    description: 'Description',
    qty: 'Qty',
    price: 'Unit price',
    pay: 'Record payment',
    payAmount: 'Amount',
    markSent: 'Mark as sent',
    close: 'Close',
    details: 'Details',
    empty: 'No invoices',
    error: 'Something went wrong, try again',
    subtotal: 'Subtotal',
    tax: 'Tax',
    discount: 'Discount',
    delete: 'Delete',
    paidDone: 'Payment recorded',
    newInvoice: 'New invoice',
    pickCustomer: 'Pick the customer',
    save: 'Save',
    cancel: 'Cancel',
    required: 'Customer is required',
    filters: { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' },
    print: 'View & print',
    share: 'Send on WhatsApp',
    shareMsg: 'Invoice',
    shareMsgFrom: 'from Wahdan Motors',
    shareTotal: 'Total',
    shareDue: 'Balance',
    shareNoPhone: 'Customer has no phone number',
  },
}

const STATUS_COLORS = {
  draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  sent: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  paid: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
  void: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
}

export default function InvoicesPanel() {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const [invoices, setInvoices] = useState([])
  const [state, setState] = useState('loading')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [customers, setCustomers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ customer: '', tax_rate: 14 })
  const [lineForm, setLineForm] = useState({ description: '', quantity: 1, unit_price: '' })
  const [notice, setNotice] = useState('')
  const [payAmount, setPayAmount] = useState('')

  const load = useCallback(() => {
    setState('loading')
    api
      .get(`/admin/invoices/${filter ? `?status=${filter}` : ''}`)
      .then((res) => {
        setInvoices(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [filter])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
  }, [])

  const open = (inv) => {
    setNotice('')
    setPayAmount('')
    if (selected?.id === inv.id) {
      setSelected(null)
      return
    }
    api.get(`/admin/invoices/${inv.id}/`).then((r) => setSelected(r.data)).catch(() => {})
  }

  const refresh = () => {
    if (selected) api.get(`/admin/invoices/${selected.id}/`).then((r) => setSelected(r.data)).catch(() => {})
    load()
  }

  const createInvoice = async (e) => {
    e.preventDefault()
    if (!form.customer) {
      setNotice(L.required)
      return
    }
    try {
      const res = await api.post('/admin/invoices/', {
        customer: form.customer,
        tax_rate: form.tax_rate || 0,
        status: 'draft',
      })
      setShowForm(false)
      load()
      setSelected(res.data)
    } catch {
      setNotice(L.error)
    }
  }

  const addLine = async () => {
    if (!lineForm.description.trim()) return
    try {
      await api.post(`/admin/invoices/${selected.id}/lines/`, {
        invoice: selected.id,
        description: lineForm.description,
        quantity: lineForm.quantity,
        unit_price: lineForm.unit_price || 0,
      })
      setLineForm({ description: '', quantity: 1, unit_price: '' })
      refresh()
    } catch {
      setNotice(L.error)
    }
  }

  const shareWhatsApp = (inv) => {
    const digits = String(inv.customer_phone || '').replace(/\D/g, '')
    if (!digits) {
      window.alert(L.shareNoPhone)
      return
    }
    const intl = digits.startsWith('0') ? `20${digits.slice(1)}` : digits
    const link = `${window.location.origin}/invoice/${inv.public_token}`
    const parts = [
      `${L.shareMsg} ${inv.number} ${L.shareMsgFrom}`,
      `${L.shareTotal}: ${Number(inv.total).toLocaleString()} EGP`,
    ]
    if (Number(inv.balance) > 0) parts.push(`${L.shareDue}: ${Number(inv.balance).toLocaleString()} EGP`)
    parts.push(link)
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(parts.join('\n'))}`, '_blank', 'noopener')
  }

  const removeLine = async (id) => {
    await api.delete(`/admin/invoices/${selected.id}/lines/${id}/`).catch(() => {})
    refresh()
  }

  const pay = async () => {
    try {
      const res = await api.post(`/admin/invoices/${selected.id}/pay/`, payAmount ? { amount: payAmount } : {})
      setSelected(res.data)
      setNotice(L.paidDone)
      setPayAmount('')
      load()
    } catch (err) {
      setNotice(err?.response?.data?.detail || L.error)
    }
  }

  const setStatus = async (status) => {
    try {
      const res = await api.patch(`/admin/invoices/${selected.id}/`, { status })
      setSelected(res.data)
      load()
    } catch (err) {
      const detail = err?.response?.data?.status || err?.response?.data?.detail
      setNotice(Array.isArray(detail) ? detail[0] : detail || L.error)
    }
  }

  const AL = i18n.language === 'ar' ? 'إجراء' : 'Actions'
  const VL = i18n.language === 'ar' ? 'العربية' : 'Vehicle'
  const renderDetail = (inv) => (
      selected?.id === inv.id && (
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <h4 className="text-sm font-black">{L.lines}</h4>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
            <tbody>
              {selected.lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5">{l.description}</td>
                  <td className="py-1.5 text-center">{Number(l.quantity)}</td>
                  <td className="py-1.5 text-end">{Number(l.unit_price).toLocaleString()}</td>
                  <td className="py-1.5 text-end font-bold">{Number(l.total).toLocaleString()}</td>
                  <td className="py-1.5 text-end">
                    <button onClick={() => removeLine(l.id)} className="text-xs text-red-500">{L.delete}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <div className="mt-2 flex flex-wrap gap-2">
            <input className={`${inputClass} sm:w-64`} placeholder={L.description} value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} />
            <input className={`${inputClass} w-24`} type="number" step="0.5" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} />
            <input className={`${inputClass} w-28`} type="number" placeholder={L.price} value={lineForm.unit_price} onChange={(e) => setLineForm({ ...lineForm, unit_price: e.target.value })} />
            <button onClick={addLine} className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white dark:bg-white dark:text-slate-900">{L.addLine}</button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
            <div className="flex flex-wrap gap-4">
              <span>{L.subtotal}: <b>{Number(selected.subtotal).toLocaleString()}</b></span>
              <span>{L.tax}: <b>{Number(selected.tax_amount).toLocaleString()}</b></span>
              <span className="text-base">{L.total}: <b>{Number(selected.total).toLocaleString()} EGP</b></span>
              <span>{L.paid}: <b>{Number(selected.amount_paid).toLocaleString()}</b></span>
              <span>{L.balance}: <b className={Number(selected.balance) > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>{Number(selected.balance).toLocaleString()}</b></span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input className={`${inputClass} w-28`} type="number" placeholder={L.payAmount} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} />
              <button onClick={pay} className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">{L.pay}</button>
              {selected.status === 'draft' && (
                <button onClick={() => setStatus('sent')} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.markSent}</button>
              )}
            </div>
          </div>
          {notice && <p className="mt-2 text-sm font-semibold text-orange-700 dark:text-amber-400">{notice}</p>}
        </div>
      )
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{L.title}</h2>
          <p className="text-sm text-slate-500">{L.subtitle}</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
          {L.newInvoice}
        </button>
      </div>

      {showForm && (
        <form onSubmit={createInvoice} className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
          <select className={`${inputClass} sm:w-72`} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })}>
            <option value="">{L.pickCustomer}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.phone}</option>
            ))}
          </select>
          <input className={`${inputClass} w-28`} type="number" value={form.tax_rate} onChange={(e) => setForm({ ...form, tax_rate: e.target.value })} placeholder={L.tax} />
          <button type="submit" className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white">{L.save}</button>
          <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700">{L.cancel}</button>
        </form>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {['', 'draft', 'sent', 'paid', 'void'].map((f) => (
          <button
            key={f || 'all'}
            onClick={() => setFilter(f)}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold ${filter === f ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {f ? (L.filters?.[f] || f) : L.all}
          </button>
        ))}
      </div>

      {state === 'error' && <p className="mt-4 text-sm text-red-500">{L.error}</p>}
      {state === 'ready' && invoices.length === 0 && <p className="mt-4 text-sm text-slate-500">{L.empty}</p>}

      <div className="mt-4 grid gap-2 lg:hidden">
        {invoices.map((inv) => (
          <div key={inv.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-black">{inv.number}</span>
                <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                <span className="font-semibold">{inv.customer_name}</span>
                {inv.work_order_number && <span className="ms-2 text-xs text-slate-500">({inv.work_order_number})</span>}
                {inv.vehicle_label && <bdi dir={i18n.language === 'ar' ? 'rtl' : 'ltr'} className="ms-2 inline-block whitespace-nowrap text-xs text-slate-500">{inv.vehicle_label}</bdi>}
                <span aria-hidden="true" className="mx-2 text-xs text-slate-400">·</span><bdi dir="ltr" className="inline-block whitespace-nowrap text-xs text-slate-500">{inv.issued_at}</bdi>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[inv.status] || ''}`}>{inv.status_label}</span>
                <span className="text-sm font-bold">{Number(inv.total).toLocaleString()} EGP</span>
                {Number(inv.balance) > 0 && <span className="text-xs font-bold text-red-700 dark:text-red-400">{L.balance}: {Number(inv.balance).toLocaleString()}</span>}
                <button onClick={() => open(inv)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                  {selected?.id === inv.id ? L.close : L.details}
                </button>
                {inv.public_token && (
                  <a
                    href={`/invoice/${inv.public_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                  >
                    {L.print}
                  </a>
                )}
                {inv.public_token && (
                  <button
                    onClick={() => shareWhatsApp(inv)}
                    className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    {L.share}
                  </button>
                )}
              </div>
            </div>

            {renderDetail(inv)}
          </div>
        ))}
      </div>

      <div className="mt-4 hidden overflow-hidden rounded-2xl border border-slate-200 lg:block dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-4 py-2.5 text-start">{L.number}</th>
              <th className="px-4 py-2.5 text-start">{L.customer}</th>
              <th className="px-4 py-2.5 text-start">{VL}</th>
              <th className="px-4 py-2.5 text-start">{L.issued}</th>
              <th className="px-4 py-2.5 text-start">{L.status}</th>
              <th className="px-4 py-2.5 text-start">{L.total}</th>
              <th className="px-4 py-2.5 text-start">{L.balance}</th>
              <th className="px-4 py-2.5 text-start">{AL}</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <Fragment key={inv.id}>
                <tr className="border-t border-slate-100 align-middle dark:border-slate-800">
                  <td className="px-4 py-3 font-black">{inv.number}</td>
                  <td className="px-4 py-3"><span className="font-semibold">{inv.customer_name}</span>{inv.work_order_number && <span className="ms-2 text-xs text-slate-500">({inv.work_order_number})</span>}</td>
                  <td className="px-4 py-3"><bdi dir={i18n.language === 'ar' ? 'rtl' : 'ltr'} className="whitespace-nowrap text-slate-600 dark:text-slate-300">{inv.vehicle_label || '—'}</bdi></td>
                  <td className="px-4 py-3"><bdi dir="ltr" className="whitespace-nowrap text-xs text-slate-500">{inv.issued_at}</bdi></td>
                  <td className="px-4 py-3"><span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[inv.status] || ''}`}>{inv.status_label}</span></td>
                  <td className="px-4 py-3 font-bold whitespace-nowrap">{Number(inv.total).toLocaleString()} EGP</td>
                  <td className="px-4 py-3 whitespace-nowrap">{Number(inv.balance) > 0 ? <b className="text-red-700 dark:text-red-400">{Number(inv.balance).toLocaleString()}</b> : <span className="text-slate-400">—</span>}</td>
                  <td className="px-4 py-3 text-end">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button onClick={() => open(inv)} className="min-h-9 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                        {selected?.id === inv.id ? L.close : L.details}
                      </button>
                      {inv.public_token && (
                        <a href={`/invoice/${inv.public_token}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                          {L.print}
                        </a>
                      )}
                      {inv.public_token && (
                        <button onClick={() => shareWhatsApp(inv)} className="min-h-9 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
                          {L.share}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {selected?.id === inv.id && (
                  <tr className="bg-slate-50/60 dark:bg-slate-900/40"><td colSpan={8} className="px-4 pb-4">{renderDetail(inv)}</td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
