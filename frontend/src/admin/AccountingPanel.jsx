import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import DateSelect from '../components/DateSelect'
import { formatDate, formatPeriod, dateSelectLabels } from '../utils/dates'
import { Num } from '../utils/bidi'
import { fmtMoney } from '../utils/money'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const btn = 'min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'
const primary = 'min-h-9 rounded-xl bg-plate-700 px-4 text-xs font-bold text-white dark:bg-band dark:text-slate-950'
const METHODS = { cash: ['كاش', 'Cash'], card: ['كارت / فيزا', 'Card'], transfer: ['تحويل بنكي', 'Bank transfer'], wallet: ['محفظة إلكترونية', 'E-wallet'], other: ['أخرى', 'Other'] }
const PSTATUS = { draft: ['مسودة', 'Draft'], received: ['اتستلمت', 'Received'], cancelled: ['ملغية', 'Cancelled'] }
const n = fmtMoney
const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (d) => new Date(Date.now() - d * 86400000).toISOString().slice(0, 10)

const T = {
  ar: {
    subtitle: 'الإيراد والمحصّل والمديونيات، المصروفات، الموردين وفواتير الشراء.',
    report: 'التقارير', expenses: 'المصروفات', suppliers: 'الموردين والمشتريات',
    from: 'من', to: 'إلى', day: 'يومي', month: 'شهري', error: 'حصلت مشكلة، جرّب تاني',
    revenue: 'الإيراد (أوامر شغل مقفولة + بيع مباشر)', invoiced: 'فواتير صادرة', collected: 'المحصّل فعليًا', receivables: 'مديونيات العملاء',
    overdueRec: 'منها متأخر', partsCost: 'تكلفة القطع', gross: 'الربح قبل المصروفات', expTotal: 'إجمالي المصروفات',
    expLinked: 'مرتبطة بأوامر شغل', expGeneral: 'مصروفات عامة', net: 'صافي الربح الفعلي', purchases: 'مشتريات مستلمة',
    supPay: 'مدفوع للموردين', supOwed: 'علينا للموردين', cashNet: 'صافي الكاش', byMethod: 'المحصّل حسب طريقة الدفع',
    byCat: 'المصروفات حسب التصنيف', period: 'الفترة', woProfit: 'ربح أوامر الشغل', wo: 'أمر الشغل', customer: 'العميل', none: 'مفيش بيانات',
    revenueNote: 'الإيراد = أوامر الشغل اللي اتقفلت + البيع المباشر. المحصّل = الدفعات الفعلية. المديونيات = المتبقي على الفواتير الصادرة. صافي الربح = الإيراد - تكلفة القطع - كل المصروفات.',
    date: 'التاريخ', category: 'التصنيف', amount: 'المبلغ', method: 'طريقة الدفع', desc: 'البيان', linkWo: 'أمر شغل (اختياري)',
    add: 'تسجيل مصروف', save: 'حفظ', edit: 'تعديل', delete: 'حذف', cancel: 'إلغاء', newCat: 'تصنيف جديد', addCat: 'إضافة تصنيف',
    cats: 'التصنيفات', confirmDel: 'متأكد من الحذف؟', pickCat: 'اختار التصنيف', total: 'الإجمالي',
    supplier: 'المورد', name: 'الاسم', phone: 'التليفون', balance: 'الرصيد علينا', addSup: 'إضافة مورد', newPurchase: 'فاتورة شراء جديدة',
    part: 'القطعة', qty: 'الكمية', cost: 'سعر الشراء', addLine: 'إضافة صنف', supRef: 'رقم فاتورة المورد', create: 'حفظ كمسودة',
    receive: 'استلام (يزوّد المخزن)', pay: 'دفع للمورد', ret: 'مرتجع للمورد', status: 'الحالة', paid: 'مدفوع', returned: 'مرتجع',
    remaining: 'المتبقي', number: 'الرقم', payments: 'الدفعات', returns: 'المرتجعات', reason: 'السبب', cancelPur: 'إلغاء المسودة',
    close: 'قفل', confirmReceive: 'استلام الفاتورة هيزوّد المخزن ومينفعش تتعدل بعد كده. متأكد؟', pickPart: 'اختار القطعة',
    pickSup: 'اختار المورد', purchasesList: 'فواتير الشراء', suppliersList: 'الموردين', noPurch: 'مفيش فواتير شراء', returnQty: 'كمية المرتجع',
    savedExpense: 'اتسجل المصروف', updatedExpense: 'اتحدّث المصروف', catAdded: 'التصنيف اتضاف', supAdded: 'المورد اتضاف',
    draftSaved: 'اتعملت مسودة فاتورة الشراء', received: 'الفاتورة اتستلمت والمخزن اتزوّد', draftCancelled: 'اتلغت المسودة',
    paidDone: 'الدفعة اتسجلت', returnedDone: 'المرتجع اتسجل',
  },
  en: {
    subtitle: 'Revenue, collections and receivables, expenses, suppliers and purchase invoices.',
    report: 'Reports', expenses: 'Expenses', suppliers: 'Suppliers and purchases',
    from: 'From', to: 'To', day: 'Daily', month: 'Monthly', error: 'Something went wrong, try again',
    revenue: 'Revenue (closed work orders + direct sales)', invoiced: 'Invoices issued', collected: 'Collected', receivables: 'Customer receivables',
    overdueRec: 'of which overdue', partsCost: 'Parts cost', gross: 'Profit before expenses', expTotal: 'Total expenses',
    expLinked: 'Linked to work orders', expGeneral: 'General expenses', net: 'Net profit', purchases: 'Purchases received',
    supPay: 'Paid to suppliers', supOwed: 'Owed to suppliers', cashNet: 'Net cash', byMethod: 'Collected by payment method',
    byCat: 'Expenses by category', period: 'Period', woProfit: 'Work order profit', wo: 'Work order', customer: 'Customer', none: 'No data',
    revenueNote: 'Revenue = closed work orders + direct sales. Collected = actual payments. Receivables = what is left on issued invoices. Net profit = revenue - parts cost - all expenses.',
    date: 'Date', category: 'Category', amount: 'Amount', method: 'Payment method', desc: 'Description', linkWo: 'Work order (optional)',
    add: 'Record expense', save: 'Save', edit: 'Edit', delete: 'Delete', cancel: 'Cancel', newCat: 'New category', addCat: 'Add category',
    cats: 'Categories', confirmDel: 'Delete this?', pickCat: 'Pick a category', total: 'Total',
    supplier: 'Supplier', name: 'Name', phone: 'Phone', balance: 'We owe', addSup: 'Add supplier', newPurchase: 'New purchase invoice',
    part: 'Part', qty: 'Qty', cost: 'Unit cost', addLine: 'Add line', supRef: 'Supplier invoice no.', create: 'Save as draft',
    receive: 'Receive (adds stock)', pay: 'Pay supplier', ret: 'Return to supplier', status: 'Status', paid: 'Paid', returned: 'Returned',
    remaining: 'Remaining', number: 'No.', payments: 'Payments', returns: 'Returns', reason: 'Reason', cancelPur: 'Cancel draft',
    close: 'Close', confirmReceive: 'Receiving adds stock and locks the invoice. Continue?', pickPart: 'Pick a part',
    pickSup: 'Pick a supplier', purchasesList: 'Purchase invoices', suppliersList: 'Suppliers', noPurch: 'No purchase invoices', returnQty: 'Return qty',
    savedExpense: 'Expense recorded', updatedExpense: 'Expense updated', catAdded: 'Category added', supAdded: 'Supplier added',
    draftSaved: 'Purchase draft created', received: 'Invoice received and stock updated', draftCancelled: 'Draft cancelled',
    paidDone: 'Payment recorded', returnedDone: 'Return recorded',
  },
}

function Card({ label, value, tone }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`mt-1 text-lg font-extrabold ${tone || ''}`} dir="ltr">{n(value)}</p>
    </div>
  )
}

function ReportTab({ L, isAr }) {
  const [from, setFrom] = useState(daysAgo(29))
  const [to, setTo] = useState(today())
  const [gran, setGran] = useState('day')
  const [d, setD] = useState(null)
  const [orders, setOrders] = useState([])
  const [err, setErr] = useState('')
  const load = useCallback(() => {
    setErr('')
    api.get('/admin/accounting/report/', { params: { from, to, granularity: gran } }).then((r) => setD(r.data)).catch((e) => setErr(apiErrorMessage(e, L.error)))
    api.get('/admin/accounting/work-orders/', { params: { from, to } }).then((r) => setOrders(r.data.orders)).catch(() => {})
  }, [from, to, gran, L.error])
  useEffect(() => { load() }, [load])
  const m = METHODS
  return (
    <div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-bold">{L.from}
          <DateSelect className="mt-1 w-72 max-w-full" value={from} onChange={setFrom} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
        <label className="text-xs font-bold">{L.to}
          <DateSelect className="mt-1 w-72 max-w-full" value={to} onChange={setTo} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
        <div className="flex gap-1">
          {['day', 'month'].map((g) => (
            <button key={g} onClick={() => setGran(g)} className={`${btn} ${gran === g ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : ''}`}>{L[g]}</button>
          ))}
        </div>
      </div>
      {err && <p className="mt-3 text-sm font-bold text-red-700">{err}</p>}
      {d && (
        <>
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">{L.revenueNote}</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Card label={L.revenue} value={d.revenue} />
            <Card label={L.invoiced} value={d.invoiced} />
            <Card label={L.collected} value={d.collected} tone="text-emerald-700" />
            <Card label={`${L.receivables} (${L.overdueRec}: ${n(d.receivables_overdue)})`} value={d.receivables} tone="text-signal-700" />
            <Card label={L.partsCost} value={d.parts_cost} />
            <Card label={L.expTotal} value={d.expenses_total} />
            <Card label={L.net} value={d.net_profit} tone={Number(d.net_profit) < 0 ? 'text-red-700' : 'text-emerald-700'} />
            <Card label={L.cashNet} value={d.cash_net} />
            <Card label={L.purchases} value={d.purchases_received} />
            <Card label={L.supPay} value={d.supplier_payments} />
            <Card label={L.supOwed} value={d.supplier_balance_owed} tone="text-signal-700" />
            <Card label={L.gross} value={d.gross_profit} />
          </div>
          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <div>
              <h4 className="text-sm font-extrabold">{L.byMethod}</h4>
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {d.collected_by_method.length === 0 && <li className="py-2 text-slate-500">{L.none}</li>}
                {d.collected_by_method.map((x) => <li key={x.method} className="flex justify-between py-1.5"><span>{(m[x.method] || [x.label, x.label])[isAr ? 0 : 1]}</span><b dir="ltr">{n(x.amount)}</b></li>)}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-extrabold">{L.byCat}</h4>
              <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {d.expenses_by_category.length === 0 && <li className="py-2 text-slate-500">{L.none}</li>}
                {d.expenses_by_category.map((x) => <li key={x.category} className="flex justify-between py-1.5"><span>{x.category}</span><b dir="ltr">{n(x.amount)}</b></li>)}
                <li className="flex justify-between py-1.5 text-xs text-slate-500"><span>{L.expLinked}</span><span dir="ltr">{n(d.expenses_linked)}</span></li>
                <li className="flex justify-between py-1.5 text-xs text-slate-500"><span>{L.expGeneral}</span><span dir="ltr">{n(d.expenses_general)}</span></li>
              </ul>
            </div>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[560px] text-start text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  {[L.period, L.revenue, L.invoiced, L.collected, L.partsCost, L.expenses, L.net].map((h) => <th key={h} className="px-2 py-2 text-start font-bold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {d.rows.length === 0 && <tr><td colSpan="7" className="py-3 text-slate-500">{L.none}</td></tr>}
                {d.rows.map((r) => (
                  <tr key={r.period} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="px-2 py-1.5 whitespace-nowrap">{formatPeriod(r.period, isAr)}</td>
                    <td className="px-2 py-1.5">{n(r.revenue)}</td><td className="px-2 py-1.5">{n(r.invoiced)}</td>
                    <td className="px-2 py-1.5">{n(r.collected)}</td><td className="px-2 py-1.5">{n(r.parts_cost)}</td>
                    <td className="px-2 py-1.5">{n(r.expenses)}</td><td className="px-2 py-1.5 font-bold">{n(r.net_profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h4 className="mt-5 text-sm font-extrabold">{L.woProfit}</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[480px] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  {[L.wo, L.customer, L.revenue, L.partsCost, L.expLinked, L.net].map((h) => <th key={h} className="px-2 py-2 text-start font-bold">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {orders.length === 0 && <tr><td colSpan="6" className="py-3 text-slate-500">{L.none}</td></tr>}
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="px-2 py-1.5 font-bold">{o.number}</td><td className="px-2 py-1.5">{o.customer}</td>
                    <td className="px-2 py-1.5">{n(o.revenue)}</td><td className="px-2 py-1.5">{n(o.parts_cost)}</td>
                    <td className="px-2 py-1.5">{n(o.linked_expenses)}</td><td className="px-2 py-1.5 font-bold">{n(o.net_profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}

function ExpensesTab({ L, isAr }) {
  const [cats, setCats] = useState([])
  const [list, setList] = useState([])
  const [from, setFrom] = useState(daysAgo(29))
  const [to, setTo] = useState(today())
  const blank = { date: today(), category: '', amount: '', method: 'cash', description: '', work_order: '' }
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [catName, setCatName] = useState('')
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const [orders, setOrders] = useState([])
  const load = useCallback(() => {
    api.get('/admin/expense-categories/').then((r) => setCats(r.data)).catch(() => {})
    api.get('/admin/expenses/', { params: { from, to } }).then((r) => setList(r.data)).catch(() => {})
  }, [from, to])
  useEffect(() => { load() }, [load])
  useEffect(() => { api.get('/admin/work-orders/').then((r) => setOrders(r.data.results || r.data)).catch(() => {}) }, [])
  const save = async () => {
    setNotice('')
    const body = { ...form, work_order: form.work_order || null }
    try {
      if (editing) await api.patch(`/admin/expenses/${editing}/`, body)
      else await api.post('/admin/expenses/', body)
      setNotice(editing ? L.updatedExpense : L.savedExpense, 'success')
      setForm(blank); setEditing(null); load()
    } catch (e) {
      const data = e?.response?.data
      setNotice(data?.amount?.[0] || data?.category?.[0] || data?.work_order?.[0] || apiErrorMessage(e, L.error))
    }
  }
  const del = async (id) => {
    if (!await askConfirm(L.confirmDel)) return
    await api.delete(`/admin/expenses/${id}/`).catch((e) => setNotice(apiErrorMessage(e, L.error)))
    load()
  }
  const addCat = async () => {
    if (!catName.trim()) return
    try { await api.post('/admin/expense-categories/', { name: catName }); setCatName(''); setNotice(L.catAdded, 'success'); load() } catch (e) { setNotice(e?.response?.data?.name?.[0] || L.error) }
  }
  const total = list.reduce((a, e) => a + Number(e.amount), 0)
  return (
    <div>
      <div>
      <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <DateSelect className="sm:col-span-1" value={form.date} onChange={(v) => setForm({ ...form, date: v })} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        <select className={inputClass} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} aria-label={L.category}>
          <option value="">{L.pickCat}</option>
          {cats.filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="number" min="0" className={inputClass} placeholder={L.amount} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} aria-label={L.amount} />
        <select className={inputClass} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} aria-label={L.method}>
          {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v[isAr ? 0 : 1]}</option>)}
        </select>
        <input className={inputClass} placeholder={L.desc} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} aria-label={L.desc} />
        <select className={inputClass} value={form.work_order} onChange={(e) => setForm({ ...form, work_order: e.target.value })} aria-label={L.linkWo}>
          <option value="">{L.linkWo}</option>
          {orders.map((o) => <option key={o.id} value={o.id}>{o.number}</option>)}
        </select>
      </div>
      <FormActions className="mt-2">
        <button className={primary} onClick={save}>{editing ? L.save : L.add}</button>
        {editing && <button className={btn} onClick={() => { setEditing(null); setForm(blank) }}>{L.cancel}</button>}
      </FormActions>
      </div>
      <div className="mt-5 flex flex-wrap items-end gap-2">
        <label className="text-xs font-bold">{L.from}
          <DateSelect className="mt-1 w-72 max-w-full" value={from} onChange={setFrom} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
        <label className="text-xs font-bold">{L.to}
          <DateSelect className="mt-1 w-72 max-w-full" value={to} onChange={setTo} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
        <p className="text-sm font-extrabold">{L.total}: <span dir="ltr">{n(total)}</span></p>
      </div>
      <ul className="mt-3 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {list.length === 0 && <li className="py-3 text-slate-500">{L.none}</li>}
        {list.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b dir="ltr">{n(e.amount)}</b> · {e.category_name}
              <span className="ms-2 text-xs text-slate-500">{formatDate(e.date, isAr)}</span>
              <span className="ms-2 text-xs text-slate-500">{(METHODS[e.method] || [e.method, e.method])[isAr ? 0 : 1]}</span>
              {e.work_order_number && <span className="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold dark:bg-slate-800">{e.work_order_number}</span>}
              {e.description && <span className="ms-2 text-xs text-slate-500">{e.description}</span>}
            </span>
            <span className="flex gap-2">
              <button className={btn} onClick={() => { setEditing(e.id); setForm({ date: e.date, category: e.category, amount: e.amount, method: e.method, description: e.description, work_order: e.work_order || '' }) }}>{L.edit}</button>
              <button className="text-xs text-red-700 dark:text-red-400" onClick={() => del(e.id)}>{L.delete}</button>
            </span>
          </li>
        ))}
      </ul>
      <h4 className="mt-6 text-sm font-extrabold">{L.cats}</h4>
      <div className="mt-2 flex flex-wrap gap-2">
        {cats.map((c) => <span key={c.id} className={`rounded-full px-3 py-1 text-xs font-bold ${c.is_active ? 'bg-slate-100 dark:bg-slate-800' : 'bg-slate-100 text-slate-400 line-through dark:bg-slate-800'}`}>{c.name} ({c.expenses_count})</span>)}
      </div>
      <div className="mt-2 flex gap-2">
        <input className={`${inputClass} sm:w-60`} placeholder={L.newCat} value={catName} onChange={(e) => setCatName(e.target.value)} />
        <button className={btn} onClick={addCat}>{L.addCat}</button>
      </div>
    </div>
  )
}

function SuppliersTab({ L, isAr }) {
  const [sups, setSups] = useState([])
  const [purchases, setPurchases] = useState([])
  const [parts, setParts] = useState([])
  const [sel, setSel] = useState(null)
  const [supForm, setSupForm] = useState({ name: '', phone: '' })
  const [pf, setPf] = useState({ supplier: '', supplier_ref: '', lines: [] })
  const [line, setLine] = useState({ part: '', quantity: 1, unit_cost: '' })
  const [pay, setPay] = useState({ amount: '', method: 'cash' })
  const [ret, setRet] = useState({ line: '', quantity: 1, reason: '' })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const load = useCallback(() => {
    api.get('/admin/suppliers/').then((r) => setSups(r.data)).catch(() => {})
    api.get('/admin/purchases/').then((r) => { setPurchases(r.data); setSel((s) => (s ? r.data.find((p) => p.id === s.id) || null : s)) }).catch(() => {})
    api.get('/admin/parts/').then((r) => setParts(r.data)).catch(() => {})
  }, [])
  useEffect(() => { load() }, [load])
  const fail = (e) => setNotice(e?.response?.data?.detail || e?.response?.data?.name?.[0] || (e?.response?.data?.lines && L.error) || apiErrorMessage(e, L.error))
  const addSup = async () => {
    try { await api.post('/admin/suppliers/', supForm); setSupForm({ name: '', phone: '' }); setNotice(L.supAdded, 'success'); load() } catch (e) { fail(e) }
  }
  const addLine = () => {
    if (!line.part || !line.unit_cost) return
    setPf({ ...pf, lines: [...pf.lines, { ...line }] }); setLine({ part: '', quantity: 1, unit_cost: '' })
  }
  const createPurchase = async () => {
    try {
      await api.post('/admin/purchases/', pf)
      setPf({ supplier: '', supplier_ref: '', lines: [] }); setNotice(L.draftSaved, 'success'); load()
    } catch (e) { fail(e) }
  }
  const act = async (url, body, message) => {
    try { await api.post(url, body || {}); setNotice(message || '', 'success'); load() } catch (e) { fail(e) }
  }
  const partName = (id) => parts.find((p) => String(p.id) === String(id))?.name_ar || id
  const supStatus = (s) => (PSTATUS[s] || [s, s])[isAr ? 0 : 1]
  return (
    <div>
      <h4 className="text-sm font-extrabold">{L.suppliersList}</h4>
      <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {sups.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{s.name}</b> <span className="text-xs text-slate-500" dir="ltr">{s.phone}</span></span>
            <span className="text-xs">{L.balance}: <b dir="ltr">{n(s.balance)}</b></span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-2">
        <input className={`${inputClass} sm:w-56`} placeholder={L.name} value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
        <input className={`${inputClass} sm:w-44`} placeholder={L.phone} value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
        <button className={btn} onClick={addSup}>{L.addSup}</button>
      </div>

      <h4 className="mt-6 text-sm font-extrabold">{L.newPurchase}</h4>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <select className={inputClass} value={pf.supplier} onChange={(e) => setPf({ ...pf, supplier: e.target.value })} aria-label={L.supplier}>
          <option value="">{L.pickSup}</option>
          {sups.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <input className={inputClass} placeholder={L.supRef} value={pf.supplier_ref} onChange={(e) => setPf({ ...pf, supplier_ref: e.target.value })} />
      </div>
      {pf.lines.length > 0 && (
        <ul className="mt-2 text-xs">
          {pf.lines.map((l, i) => <li key={i} className="py-1">{partName(l.part)} × {l.quantity} @ {n(l.unit_cost)}</li>)}
        </ul>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        <select className={`${inputClass} sm:w-64`} value={line.part} onChange={(e) => setLine({ ...line, part: e.target.value })} aria-label={L.part}>
          <option value="">{L.pickPart}</option>
          {parts.map((p) => <option key={p.id} value={p.id}>{p.name_ar}</option>)}
        </select>
        <input type="number" min="1" className={`${inputClass} w-24`} value={line.quantity} onChange={(e) => setLine({ ...line, quantity: e.target.value })} aria-label={L.qty} />
        <input type="number" min="0" className={`${inputClass} w-28`} placeholder={L.cost} value={line.unit_cost} onChange={(e) => setLine({ ...line, unit_cost: e.target.value })} aria-label={L.cost} />
        <button className={btn} onClick={addLine}>{L.addLine}</button>
        <button className={primary} onClick={createPurchase} disabled={!pf.supplier || pf.lines.length === 0}>{L.create}</button>
      </div>

      <h4 className="mt-6 text-sm font-extrabold">{L.purchasesList}</h4>
      <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {purchases.length === 0 && <li className="py-3 text-slate-500">{L.noPurch}</li>}
        {purchases.map((p) => (
          <li key={p.id} className="py-2">
            <button className="flex w-full flex-wrap items-center justify-between gap-2 text-start" onClick={() => setSel(sel?.id === p.id ? null : p)}>
              <span><b>{p.number}</b> · {p.supplier_name} <span className="ms-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold dark:bg-slate-800">{supStatus(p.status)}</span></span>
              <span className="text-xs" dir="ltr">{n(p.total)} · {L.remaining} {n(p.balance)}</span>
            </button>
            {sel?.id === p.id && (
              <div className="mt-2 rounded-xl bg-slate-50 p-3 text-xs dark:bg-slate-900">
                <table className="w-full">
                  <tbody>
                    {p.lines.map((l) => (
                      <tr key={l.id}><td className="py-1">{l.part_name}</td><td>{l.quantity}</td><td dir="ltr">{n(l.unit_cost)}</td><td dir="ltr" className="font-bold">{n(l.total)}</td>{l.returned_qty > 0 && <td className="text-signal-700">{L.returned} {l.returned_qty}</td>}</tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-2">{L.paid}: <b dir="ltr">{n(p.paid)}</b> · {L.returned}: <b dir="ltr">{n(p.returned_total)}</b> · {L.remaining}: <b dir="ltr">{n(p.balance)}</b></p>
                {p.payments.map((x) => <p key={x.id} className="text-slate-500">{L.payments}: <Num>{n(x.amount)}</Num> · {formatDate(x.paid_at, isAr)}</p>)}
                {p.returns.map((x) => <p key={x.id} className="text-slate-500">{L.returns}: {x.part} × <Num>{x.quantity}</Num> · {formatDate(x.returned_at, isAr)}</p>)}
                {p.status === 'draft' && (
                  <div className="mt-2 flex gap-2">
                    <button className={primary} onClick={async () => (await askConfirm(L.confirmReceive)) && act(`/admin/purchases/${p.id}/receive/`, null, L.received)}>{L.receive}</button>
                    <button className={btn} onClick={() => act(`/admin/purchases/${p.id}/cancel/`, null, L.draftCancelled)}>{L.cancelPur}</button>
                  </div>
                )}
                {p.status === 'received' && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <input type="number" min="0" className={`${inputClass} w-28`} placeholder={L.amount} value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} aria-label={L.amount} />
                    <select className={`${inputClass} w-36`} value={pay.method} onChange={(e) => setPay({ ...pay, method: e.target.value })} aria-label={L.method}>
                      {Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v[isAr ? 0 : 1]}</option>)}
                    </select>
                    <button className={primary} onClick={() => act(`/admin/purchases/${p.id}/pay/`, pay.amount ? pay : { method: pay.method }, L.paidDone).then(() => setPay({ ...pay, amount: '' }))}>{L.pay}</button>
                    <select className={`${inputClass} w-44`} value={ret.line} onChange={(e) => setRet({ ...ret, line: e.target.value })} aria-label={L.part}>
                      <option value="">{L.pickPart}</option>
                      {p.lines.map((l) => <option key={l.id} value={l.id}>{l.part_name}</option>)}
                    </select>
                    <input type="number" min="1" className={`${inputClass} w-20`} value={ret.quantity} onChange={(e) => setRet({ ...ret, quantity: e.target.value })} aria-label={L.returnQty} />
                    <input className={`${inputClass} w-40`} placeholder={L.reason} value={ret.reason} onChange={(e) => setRet({ ...ret, reason: e.target.value })} />
                    <button className={btn} onClick={() => ret.line && act(`/admin/purchases/${p.id}/return/`, ret, L.returnedDone)}>{L.ret}</button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function AccountingPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [tab, setTab] = useState('report')
  const tabs = [['report', L.report], ['expenses', L.expenses], ['suppliers', L.suppliers]]
  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`${btn} ${tab === k ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : ''}`}>{label}</button>
        ))}
      </div>
      <div className="mt-4">
        {tab === 'report' && <ReportTab L={L} isAr={isAr} />}
        {tab === 'expenses' && <ExpensesTab L={L} isAr={isAr} />}
        {tab === 'suppliers' && <SuppliersTab L={L} isAr={isAr} />}
      </div>
    </div>
  )
}
