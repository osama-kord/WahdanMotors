import { Fragment, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAddons } from './addons'
import api from '../api/client'
import SaleDrawer from './SaleDrawer'
import ThermalReceipt from '../components/ThermalReceipt'
import { askConfirm, openSheet } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { apiErrorMessage } from '../utils/apiErrors'
import { formatDate } from '../utils/dates'
import { Num } from '../utils/bidi'
import { fmtMoney } from '../utils/money'
import { VehicleTag } from '../components/Plate'

const METHODS = { cash: ['كاش', 'Cash'], card: ['كارت / فيزا', 'Card'], transfer: ['تحويل بنكي', 'Bank transfer'], wallet: ['محفظة إلكترونية', 'E-wallet'], other: ['أخرى', 'Other'] }
const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    title: 'الفواتير',
    subtitle: 'فواتير أوامر الشغل والبيع المباشر، المدفوع والمتبقي، وتسجيل الدفعات.',
    directSale: 'بيع مباشر',
    pickPart: 'اختار قطعة من المخزن',
    orWrite: 'بند مكتوب (من غير مخزن)',
    stock: 'الرصيد',
    voidSaleConfirm: 'هتلغي الفاتورة وقطعها هترجع المخزن. الفاتورة الملغية مش بترجع تاني.',
    lineSaleConfirm: 'تحذف البند ده؟ لو قطعة هترجع المخزن.',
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
    payTitle: 'تسجيل دفع',
    payHint: 'سيبه فاضي لو العميل دفع المتبقي كله.',
    payMethodLabel: 'طريقة الدفع',
    reverseTitle: 'عكس الدفعة',
    voidTitle: 'إلغاء الفاتورة',
    voidDone: 'الفاتورة اتلغت',
    reverseDone: 'اتسجل القيد العكسي',
    markSent: 'تحديد كمرسلة',
    backToDraft: 'رجوع لمسودة',
    voidInv: 'إلغاء الفاتورة',
    voidConfirm: 'متأكد إنك عاوز تلغي الفاتورة دي؟ مش هتتحسب في أي رقم ومينفعش يتسجل عليها دفع.',
    lineConfirm: 'متأكد إنك عاوز تحذف البند ده؟ هيتحذف نهائي وهيتسجل في سجل المراجعة.',
    locked: 'البنود مقفولة بعد الإرسال. لو محتاج تعدّل رجّعها مسودة (لو مفيش دفعات).',
    paymentsTitle: 'الدفعات',
    reverse: 'عكس الدفعة',
    reversed: 'اتعكست',
    reversal: 'قيد عكسي',
    reverseConfirm: 'هتتسجل دفعة عكسية بنفس المبلغ بالسالب والدفعة الأصلية هتفضل ظاهرة. كمل؟',
    reverseReason: 'سبب العكس (اختياري)',
    confirmBtn: 'تأكيد',
    help: {
      draft: 'مسودة: لسه بتتجهّز. تقدر تعدّل بنودها، ومش محسوبة في المتبقي، ولينك العميل مقفول، ومينفعش يتسجل عليها دفع لحد ما تعلّمها مرسلة. «مرسلة» مجرد علامة منك، مش بتبعت حاجة للعميل.',
      sent: 'مرسلة: علامة إنك بعتّها للعميل (مفيش إرسال تلقائي). بنودها مقفولة والمتبقي محسوب.',
      paid: 'مدفوعة: الدفعات المسجلة غطّت الإجمالي. بنودها مقفولة.',
      void: 'ملغية: مش محسوبة في أي رقم، ومينفعش يتسجل عليها دفع.',
    },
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
    filters: { draft: 'مسودة', sent: 'مرسلة', paid: 'مدفوعة', void: 'ملغية' },
    print: 'عرض وطباعة',
    receiptPrint: 'طباعة ريسيت',
    share: 'إرسال واتساب',
    shareMsg: 'فاتورة',
    shareMsgFrom: 'من وهدان موتورز',
    shareTotal: 'الإجمالي',
    shareDue: 'المتبقي',
    shareNoPhone: 'العميل مالوش رقم موبايل',
  },
  en: {
    title: 'Invoices',
    subtitle: 'Work-order and direct sale invoices, paid and outstanding balances, payment recording.',
    directSale: 'Direct sale',
    pickPart: 'Pick a part from stock',
    orWrite: 'Written line (no stock)',
    stock: 'Stock',
    voidSaleConfirm: 'The invoice will be voided and its parts go back to stock. A void invoice cannot be reopened.',
    lineSaleConfirm: 'Delete this line? If it is a part, it goes back to stock.',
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
    payTitle: 'Record payment',
    payHint: 'Leave empty if the customer paid the whole balance.',
    payMethodLabel: 'Payment method',
    reverseTitle: 'Reverse payment',
    voidTitle: 'Void invoice',
    voidDone: 'Invoice voided',
    reverseDone: 'Reversal entry recorded',
    markSent: 'Mark as sent',
    backToDraft: 'Back to draft',
    voidInv: 'Void invoice',
    voidConfirm: 'Void this invoice? It will not count in any total and no payment can be recorded.',
    lineConfirm: 'Delete this line? It is permanent and is written to the audit log.',
    locked: 'Lines are locked once sent. Move it back to draft to edit (only if there are no payments).',
    paymentsTitle: 'Payments',
    reverse: 'Reverse payment',
    reversed: 'Reversed',
    reversal: 'Reversal entry',
    reverseConfirm: 'A reversal entry with the same amount (negative) will be recorded and the original payment stays visible. Continue?',
    reverseReason: 'Reason (optional)',
    confirmBtn: 'Confirm',
    help: {
      draft: 'Draft: still being prepared. Lines can be edited, it is not counted in Balance, the customer link is closed, and no payment can be recorded until it is marked sent. "Sent" is only a mark you set, nothing is sent to the customer.',
      sent: 'Sent: a mark that you gave it to the customer (nothing is sent automatically). Lines are locked and the balance counts.',
      paid: 'Paid: recorded payments cover the total. Lines are locked.',
      void: 'Void: not counted anywhere, no payment can be recorded.',
    },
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
    filters: { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' },
    print: 'View & print',
    receiptPrint: 'Print receipt',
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

const STATUS_EN = { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' }

export default function InvoicesPanel() {
  const { addons } = useAddons()
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const isAr = i18n.language === 'ar'
  const statusText = (inv) => (i18n.language === 'ar' ? inv.status_label : STATUS_EN[inv.status] || inv.status_label)
  const [invoices, setInvoices] = useState([])
  const [state, setState] = useState('loading')
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(null)
  const [customers, setCustomers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [parts, setParts] = useState([])
  const [lineForm, setLineForm] = useState({ part: '', description: '', quantity: 1, unit_price: '' })
  const [showReceipt, setShowReceipt] = useState(false)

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

  const loadParts = useCallback(() => {
    api.get('/admin/parts/').then((r) => setParts(r.data.filter((p) => p.is_active))).catch(() => {})
  }, [])

  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
    loadParts()
  }, [loadParts])

  const open = (inv) => {
    setShowReceipt(false)
    if (selected?.id === inv.id) {
      setSelected(null)
      return
    }
    api.get(`/admin/invoices/${inv.id}/`).then((r) => setSelected(r.data)).catch(() => {})
  }

  const refresh = () => {
    if (selected) api.get(`/admin/invoices/${selected.id}/`).then((r) => setSelected(r.data)).catch(() => {})
    load()
    loadParts()
  }

  const saleSaved = (inv) => {
    setShowForm(false)
    setSelected(inv)
    setFilter('')
    load()
    loadParts()
    setShowReceipt(true)
  }

  const addLine = async () => {
    if (!lineForm.part && !lineForm.description.trim()) return
    try {
      await api.post(`/admin/invoices/${selected.id}/lines/`, {
        invoice: selected.id,
        ...(lineForm.part ? { part: lineForm.part } : { description: lineForm.description }),
        quantity: lineForm.quantity,
        unit_price: lineForm.unit_price || 0,
      })
      setLineForm({ part: '', description: '', quantity: 1, unit_price: '' })
      refresh()
    } catch (err) {
      showToast(apiErrorMessage(err, L.error), 'error')
    }
  }

  const shareWhatsApp = (inv) => {
    const digits = String(inv.customer_phone || '').replace(/\D/g, '')
    if (!digits) {
      showToast(L.shareNoPhone, 'error')
      return
    }
    const intl = digits.startsWith('0') ? `20${digits.slice(1)}` : digits
    const link = `${window.location.origin}/invoice/${inv.public_token}`
    const parts = [
      `${L.shareMsg} ${inv.number} ${L.shareMsgFrom}`,
      `${L.shareTotal}: ${fmtMoney(inv.total)} EGP`,
    ]
    if (inv.status !== 'void' && Number(inv.balance) > 0) parts.push(`${L.shareDue}: ${fmtMoney(inv.balance)} EGP`)
    parts.push(link)
    window.open(`https://wa.me/${intl}?text=${encodeURIComponent(parts.join('\n'))}`, '_blank', 'noopener')
  }

  const removeLine = async (id) => {
    if (!await askConfirm(selected.direct_sale ? L.lineSaleConfirm : L.lineConfirm)) return
    await api.delete(`/admin/invoices/${selected.id}/lines/${id}/`).catch((err) => showToast(apiErrorMessage(err, L.error), 'error'))
    refresh()
  }

  const pay = async () => {
    const methods = Object.entries(METHODS).map(([value, v]) => ({ value, label: v[i18n.language === 'ar' ? 0 : 1] }))
    const balance = Number(selected.balance)
    const res = await openSheet({
      title: `${L.payTitle} · ${selected.number}`,
      description: `${L.balance}: \u200E${fmtMoney(balance)} EGP\u200E`,
      submitLabel: L.pay,
      fields: [
        { name: 'amount', label: L.payAmount, type: 'number', step: 'any', min: '0', placeholder: String(balance), hint: L.payHint },
        { name: 'method', label: L.payMethodLabel, type: 'select', options: methods, defaultValue: 'cash' },
      ],
      onSubmit: async (v) => {
        try {
          const r = await api.post(`/admin/invoices/${selected.id}/pay/`, v.amount ? { amount: v.amount, method: v.method } : { method: v.method })
          return r.data
        } catch (err) {
          const msg = apiErrorMessage(err, L.error)
          // the amount is the only thing the user can fix here, so the error goes next to it
          if (err?.response?.status === 400 && err.response.data?.detail && /مبلغ|amount/i.test(msg)) throw { fieldErrors: { amount: msg } }
          throw new Error(msg)
        }
      },
    })
    if (res && res.id) {
      setSelected(res)
      load()
      showToast(L.paidDone)
    }
  }

  const reversePayment = async (p) => {
    const res = await openSheet({
      title: `${L.reverseTitle} · \u200E${fmtMoney(p.amount)} EGP\u200E`,
      description: L.reverseConfirm,
      tone: 'danger',
      submitLabel: L.reverseTitle,
      fields: [{ name: 'note', label: L.reverseReason, type: 'text' }],
      onSubmit: async (v) => {
        try {
          const r = await api.post(`/admin/invoices/${selected.id}/payments/${p.id}/reverse/`, { note: String(v.note || '').trim() })
          return r.data
        } catch (err) {
          throw new Error(apiErrorMessage(err, L.error))
        }
      },
    })
    if (res && res.id) {
      setSelected(res)
      load()
      showToast(L.reverseDone)
    }
  }

  const voidInvoice = async () => {
    const ok = await openSheet({
      title: `${L.voidTitle} · ${selected.number}`,
      description: selected.direct_sale ? L.voidSaleConfirm : L.voidConfirm,
      tone: 'danger',
      submitLabel: L.voidTitle,
      fields: [],
      onSubmit: async () => {
        try {
          await commitStatus('void')
          return true
        } catch (err) {
          throw new Error(statusError(err))
        }
      },
    })
    if (ok) {
      showToast(L.voidDone)
      loadParts()
    }
  }

  const statusError = (err) => {
    const detail = err?.response?.data?.status || err?.response?.data?.detail
    return (Array.isArray(detail) ? detail[0] : detail) || apiErrorMessage(err, L.error)
  }

  const commitStatus = async (status) => {
    const res = await api.patch(`/admin/invoices/${selected.id}/`, { status })
    setSelected(res.data)
    // الكارت فوق يتحدّث على طول (الحالة وزرار الواتساب) من غير ما يستنى تحميل القايمة
    setInvoices((list) => (Array.isArray(list) ? list.map((x) => (x.id === res.data.id ? { ...x, ...res.data } : x)) : list))
    load()
  }

  const setStatus = async (status) => {
    try {
      await commitStatus(status)
    } catch (err) {
      showToast(statusError(err), 'error')
    }
  }

  const AL = i18n.language === 'ar' ? 'إجراء' : 'Actions'
  const VL = i18n.language === 'ar' ? 'العربية' : 'Vehicle'
  const renderDetail = (inv) => (
      selected?.id === inv.id && (
        <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:bg-slate-900 dark:text-slate-300">{L.help[selected.status]}</p>
          <h4 className="text-sm font-extrabold">{L.lines}</h4>
          <div className="mt-2 overflow-x-auto"><table className="w-full text-sm">
            <tbody>
              {selected.lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-1.5">{l.description}</td>
                  <td className="py-1.5 text-center">{Number(l.quantity)}</td>
                  <td className="py-1.5 text-end"><Num>{fmtMoney(l.unit_price)}</Num></td>
                  <td className="py-1.5 text-end font-bold"><Num>{fmtMoney(l.total)}</Num></td>
                  <td className="py-1.5 text-end">
                    {selected.status === 'draft' && <button onClick={() => removeLine(l.id)} className="text-xs text-red-700 dark:text-red-400">{L.delete}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {selected.status !== 'draft' && <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{L.locked}</p>}
          <div className={`mt-2 flex flex-wrap gap-2 ${selected.status !== 'draft' ? 'hidden' : ''}`}>
            {selected.direct_sale && (
              <select
                className={`${inputClass} sm:w-64`}
                aria-label={L.pickPart}
                value={lineForm.part}
                onChange={(e) => {
                  const p = parts.find((x) => String(x.id) === e.target.value)
                  setLineForm({ ...lineForm, part: e.target.value, unit_price: p ? Number(p.sale_price) : '' })
                }}
              >
                <option value="">{L.orWrite}</option>
                {parts.map((p) => <option key={p.id} value={p.id} disabled={p.stock_qty < 1}>{p.name_ar} — {L.stock} {p.stock_qty}</option>)}
              </select>
            )}
            <input className={`${inputClass} sm:w-64 ${lineForm.part ? 'hidden' : ''}`} placeholder={L.description} value={lineForm.description} onChange={(e) => setLineForm({ ...lineForm, description: e.target.value })} />
            <input className={`${inputClass} w-24`} type="number" min="0.5" step="0.5" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} />
            <input className={`${inputClass} w-28`} type="number" placeholder={L.price} value={lineForm.unit_price} onChange={(e) => setLineForm({ ...lineForm, unit_price: e.target.value })} />
            <button onClick={addLine} className="rounded-xl bg-plate-700 px-4 py-2 text-xs font-bold text-white dark:bg-band dark:text-slate-950">{L.addLine}</button>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900">
            <div className="flex flex-wrap gap-4">
              <span>{L.subtotal}: <b><Num>{fmtMoney(selected.subtotal)}</Num></b></span>
              <span>{L.tax}: <b><Num>{fmtMoney(selected.tax_amount)}</Num></b></span>
              <span className="text-base">{L.total}: <b><Num>{fmtMoney(selected.total)} EGP</Num></b></span>
              <span>{L.paid}: <b><Num>{fmtMoney(selected.amount_paid)}</Num></b></span>
              <span>{L.balance}: <b className={Number(selected.balance) > 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-400'}>{['draft', 'void'].includes(selected.status) ? '—' : fmtMoney(selected.balance)}</b></span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {selected.status !== 'draft' && selected.status !== 'void' && Number(selected.balance) > 0 && (
                <button onClick={pay} className="min-h-9 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">{L.pay}</button>
              )}
              {selected.status !== 'void' && (
                <button onClick={() => setShowReceipt(true)} className="min-h-9 rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.receiptPrint}</button>
              )}
              {selected.status !== 'draft' && selected.status !== 'void' && selected.public_token && (
                <button onClick={() => shareWhatsApp(selected)} className="min-h-9 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800">{L.share}</button>
              )}
              {selected.status === 'draft' && (
                <button onClick={() => setStatus('sent')} className="min-h-9 rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.markSent}</button>
              )}
              {selected.status === 'sent' && Number(selected.amount_paid) === 0 && (
                <button onClick={() => setStatus('draft')} className="min-h-9 rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold dark:border-slate-700">{L.backToDraft}</button>
              )}
              {(selected.status === 'draft' || selected.status === 'sent') && Number(selected.amount_paid) === 0 && (
                <button onClick={voidInvoice} className="min-h-9 rounded-xl border border-red-300 px-4 py-2 text-xs font-bold text-red-700 dark:border-red-900 dark:text-red-400">{L.voidInv}</button>
              )}
            </div>
          </div>
          {(selected.payments || []).length > 0 && (
            <div className="mt-4">
              <h4 className="text-sm font-extrabold">{L.paymentsTitle}</h4>
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {selected.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      <b dir="ltr"><Num>{fmtMoney(p.amount)} EGP</Num></b>
                      <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">{formatDate(p.paid_at, isAr)}</span>
                      {p.method && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">{(METHODS[p.method] || [p.method, p.method])[i18n.language === 'ar' ? 0 : 1]}</span>}
                      {p.reversal_of && <span className="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{L.reversal}</span>}
                      {p.reversed && <span className="ms-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-900/40 dark:text-red-300">{L.reversed}</span>}
                      {p.note && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">{p.note}</span>}
                    </span>
                    {Number(p.amount) > 0 && !p.reversed && selected.status !== 'void' && (
                      <button onClick={() => reversePayment(p)} className="min-h-9 rounded-lg border border-red-300 px-3 py-1 text-xs font-bold text-red-700 dark:border-red-900 dark:text-red-400">{L.reverse}</button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )
  )

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold">{L.title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">{L.subtitle}</p>
        </div>
        <button onClick={() => setShowForm(true)} className="rounded-lg bg-signal-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-signal-600">
          {L.newInvoice}
        </button>
      </div>

      {showForm && <SaleDrawer isAr={isAr} parts={parts} customers={customers} onClose={() => setShowForm(false)} onSaved={saleSaved} />}

      <div className="mt-4 flex flex-wrap gap-2">
        {['', 'draft', 'sent', 'paid', 'void'].map((f) => (
          <button
            key={f || 'all'}
            onClick={() => setFilter(f)}
            className={`min-h-11 rounded-lg px-3 py-1.5 text-xs font-bold ${filter === f ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300'}`}
          >
            {f ? (L.filters?.[f] || f) : L.all}
          </button>
        ))}
      </div>

      {state === 'error' && <p className="mt-4 text-sm text-red-700 dark:text-red-400">{L.error}</p>}
      {state === 'ready' && invoices.length === 0 && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{L.empty}</p>}

      <div className="mt-4 grid gap-2 lg:hidden">
        {invoices.map((inv) => (
          <div key={inv.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-800 bg-white dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-extrabold">{inv.number}</span>
                <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                <span className="font-semibold">{inv.customer_name}</span>
                {inv.work_order_number && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">({inv.work_order_number})</span>}
                {inv.direct_sale && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">({L.directSale})</span>}
                {addons.quotations && inv.quotation_label && <span className="ms-2 text-xs text-slate-500 dark:text-slate-400">· {inv.quotation_label}</span>}
                {inv.vehicle_label && <VehicleTag label={inv.vehicle_label} plate={inv.vehicle_plate} />}
                <span aria-hidden="true" className="mx-2 text-xs text-slate-500 dark:text-slate-400">·</span><span className="inline-block whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{formatDate(inv.issued_at, isAr)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[inv.status] || ''}`}>{statusText(inv)}</span>
                <span className="text-sm font-bold"><Num>{fmtMoney(inv.total)} EGP</Num></span>
                {!['draft', 'void'].includes(inv.status) && Number(inv.balance) > 0 && <span className="text-xs font-bold text-red-700 dark:text-red-400">{L.balance}: <Num>{fmtMoney(inv.balance)}</Num></span>}
                <button onClick={() => open(inv)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                  {selected?.id === inv.id ? L.close : L.details}
                </button>
                {inv.public_token && inv.status !== 'draft' && inv.status !== 'void' && (
                  <a
                    href={`/invoice/${inv.public_token}`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                  >
                    {L.print}
                  </a>
                )}
                {inv.public_token && inv.status !== 'draft' && inv.status !== 'void' && (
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

      <div className="mt-4 hidden overflow-hidden rounded-xl border border-slate-200 lg:block dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2.5 text-start">{L.number}</th>
              <th className="px-3 py-2.5 text-start">{L.customer}</th>
              <th className="px-3 py-2.5 text-start">{VL}</th>
                            <th className="px-3 py-2.5 text-start">{L.status}</th>
              <th className="px-3 py-2.5 text-start">{L.total}</th>
              <th className="px-3 py-2.5 text-start">{L.balance}</th>
              <th className="px-3 py-2.5 text-start">{AL}</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => (
              <Fragment key={inv.id}>
                <tr className="border-t border-slate-100 align-middle dark:border-slate-800">
                  <td className="px-3 py-3"><div className="whitespace-nowrap font-extrabold">{inv.number}</div><span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">{formatDate(inv.issued_at, isAr)}</span></td>
                  <td className="px-3 py-3"><div className="font-semibold">{inv.customer_name}</div>{(inv.work_order_number || inv.direct_sale) && <div className="text-xs text-slate-500 dark:text-slate-400">{inv.work_order_number || L.directSale}</div>}</td>
                  <td className="px-3 py-3"><VehicleTag label={inv.vehicle_label} plate={inv.vehicle_plate} /></td>
                  <td className="px-3 py-3"><span className={`rounded-lg px-2.5 py-1 text-xs font-bold ${STATUS_COLORS[inv.status] || ''}`}>{statusText(inv)}</span></td>
                  <td className="px-3 py-3 font-bold whitespace-nowrap"><Num>{fmtMoney(inv.total)} EGP</Num></td>
                  <td className="px-3 py-3 whitespace-nowrap">{!['draft', 'void'].includes(inv.status) && Number(inv.balance) > 0 ? <b className="text-red-700 dark:text-red-400"><Num>{fmtMoney(inv.balance)}</Num></b> : <span className="text-slate-500 dark:text-slate-400">—</span>}</td>
                  <td className="px-3 py-3 text-end">
                    <div className="flex flex-nowrap items-center justify-end gap-1.5">
                      <button onClick={() => open(inv)} className="min-h-9 whitespace-nowrap rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-bold dark:border-slate-700">
                        {selected?.id === inv.id ? L.close : L.details}
                      </button>
                      {inv.public_token && inv.status !== 'draft' && inv.status !== 'void' && (
                        <a href={`/invoice/${inv.public_token}`} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                          {L.print}
                        </a>
                      )}
                      {inv.public_token && inv.status !== 'draft' && inv.status !== 'void' && (
                        <button onClick={() => shareWhatsApp(inv)} className="min-h-9 whitespace-nowrap rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800">
                          {L.share}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {selected?.id === inv.id && (
                  <tr className="bg-slate-50/60 dark:bg-slate-900/40"><td colSpan={7} className="px-4 pb-4">{renderDetail(inv)}</td></tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {showReceipt && selected && <ThermalReceipt inv={selected} isAr={isAr} onClose={() => setShowReceipt(false)} />}
    </div>
  )
}
