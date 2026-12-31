import { useState } from 'react'
import api from '../api/client'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'
import { apiErrorMessage } from '../utils/apiErrors'
import { Num } from '../utils/bidi'
import { fmtMoney } from '../utils/money'

const METHODS = [['cash', 'كاش', 'Cash'], ['card', 'كارت / فيزا', 'Card'], ['transfer', 'تحويل بنكي', 'Bank transfer'], ['wallet', 'محفظة إلكترونية', 'E-wallet'], ['other', 'أخرى', 'Other']]
const WRITTEN = 'written'
let nextKey = 1
const emptyLine = () => ({ key: nextKey++, part: '', description: '', quantity: 1, unit_price: '' })

// بيع مباشر من غير أمر شغل: زبون خد قطعة ومشي.
// حفظة واحدة بتعمل الفاتورة، وتخصم القطع من المخزن، وتسجل الدفع.
export default function SaleDrawer({ isAr, parts, customers, onClose, onSaved }) {
  const tr = (ar, en) => (isAr ? ar : en)
  const [customer, setCustomer] = useState('')
  const [lines, setLines] = useState(() => [emptyLine()])
  const [discount, setDiscount] = useState('')
  const [tax, setTax] = useState('')
  const [method, setMethod] = useState('cash')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const partOf = (line) => parts.find((p) => String(p.id) === line.part)
  const edit = (key, patch) => setLines((list) => list.map((l) => (l.key === key ? { ...l, ...patch } : l)))
  const pick = (key, value) => {
    const part = parts.find((p) => String(p.id) === value)
    edit(key, { part: value, unit_price: part ? Number(part.sale_price) : '' })
  }

  const subtotal = lines.reduce((sum, l) => sum + (Number(l.quantity) || 0) * (Number(l.unit_price) || 0), 0)
  const total = subtotal + (subtotal * (Number(tax) || 0)) / 100 - (Number(discount) || 0)

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const filled = lines.filter((l) => l.part)
    if (!filled.length) {
      setError(tr('اختار قطعة أو ضيف بند واحد على الأقل.', 'Pick a part or add at least one line.'))
      return
    }
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/admin/invoices/', {
        ...(customer ? { customer } : {}),
        tax_rate: tax || 0,
        discount: discount || 0,
        ...(method ? { payment_method: method } : {}),
        lines: filled.map((l) => ({
          ...(l.part === WRITTEN ? { description: l.description.trim() } : { part: Number(l.part) }),
          quantity: l.quantity,
          unit_price: l.unit_price === '' ? 0 : l.unit_price,
        })),
      })
      onSaved(data)
    } catch (err) {
      setError(apiErrorMessage(err, tr('مش قادرين نحفظ. راجع النت وجرّب تاني.', 'Could not save. Check your connection and try again.')))
      setBusy(false)
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={tr('فاتورة بيع مباشر', 'Direct sale invoice')}
      description={tr('لزبون خد قطعة من غير أمر شغل. القطع بتتخصم من المخزن أول ما تحفظ.', 'For a customer who buys parts without a work order. Parts leave the stock when you save.')}
      onSubmit={submit}
      footer={
        <>
          <button type="submit" disabled={busy} className={drawerBtn.primary}>{busy ? tr('بنحفظ...', 'Saving...') : tr('حفظ الفاتورة', 'Save invoice')}</button>
          <button type="button" onClick={onClose} className={drawerBtn.secondary}>{tr('إلغاء', 'Cancel')}</button>
          <span className="ms-auto text-sm">{tr('الإجمالي', 'Total')}: <b className="text-base"><Num>{fmtMoney(total)} EGP</Num></b></span>
        </>
      }
    >
      <div className="grid gap-5">
        <Field label={tr('العميل', 'Customer')} hint={customer ? '' : tr('لو عايز الفاتورة باسم الزبون، ضيفه من صفحة العملاء الأول.', 'To put the customer’s name on the invoice, add them from Customers first.')}>
          <select className={fieldClass} value={customer} onChange={(e) => setCustomer(e.target.value)}>
            <option value="">{tr('زبون نقدي (من غير بيانات)', 'Walk-in customer (no details)')}</option>
            {customers.filter((c) => c.phone).map((c) => <option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}
          </select>
        </Field>

        {lines.map((l, i) => {
          const part = partOf(l)
          const short = part && Number(l.quantity) > part.stock_qty
          return (
            <fieldset key={l.key} className="grid gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800">
              <legend className="sr-only">{tr('بند', 'Line')} {i + 1}</legend>
              <Field label={tr('القطعة', 'Part')} required>
                <select className={fieldClass} value={l.part} onChange={(e) => pick(l.key, e.target.value)}>
                  <option value="">{tr('اختار من المخزن', 'Pick from stock')}</option>
                  {parts.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.stock_qty < 1}>{p.name_ar} ({p.code}) — {tr('الرصيد', 'Stock')} {p.stock_qty}</option>
                  ))}
                  <option value={WRITTEN}>{tr('بند تاني مش من المخزن', 'Something else, not from stock')}</option>
                </select>
              </Field>
              {l.part === WRITTEN && (
                <Field label={tr('الوصف', 'Description')} required>
                  <input className={fieldClass} maxLength={200} value={l.description} onChange={(e) => edit(l.key, { description: e.target.value })} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field label={tr('الكمية', 'Quantity')}>
                  <input className={fieldClass} type="number" inputMode="numeric" min={part ? 1 : 0.01} step={part ? 1 : 'any'} required value={l.quantity} aria-invalid={Boolean(short)} onChange={(e) => edit(l.key, { quantity: e.target.value })} />
                </Field>
                <Field label={tr('سعر الوحدة', 'Unit price')}>
                  <input className={fieldClass} type="number" inputMode="decimal" min="0" step="any" value={l.unit_price} onChange={(e) => edit(l.key, { unit_price: e.target.value })} />
                </Field>
              </div>
              {short && <p role="alert" className="text-xs font-semibold text-red-700 dark:text-red-400">{tr(`الرصيد المتاح ${part.stock_qty} فقط`, `Only ${part.stock_qty} left in stock`)}</p>}
              {lines.length > 1 && (
                <button type="button" onClick={() => setLines((list) => list.filter((x) => x.key !== l.key))} className="min-h-11 justify-self-start text-sm font-semibold text-red-700 dark:text-red-400">{tr('شيل البند', 'Remove line')}</button>
              )}
            </fieldset>
          )
        })}
        <button type="button" onClick={() => setLines((list) => [...list, emptyLine()])} className={`${drawerBtn.secondary} justify-self-start`}>{tr('ضيف قطعة تانية', 'Add another part')}</button>

        <div className="grid grid-cols-2 gap-3">
          <Field label={tr('خصم (جنيه)', 'Discount (EGP)')}>
            <input className={fieldClass} type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </Field>
          <Field label={tr('الضريبة (%)', 'Tax (%)')}>
            <input className={fieldClass} type="number" inputMode="decimal" min="0" max="100" step="any" placeholder="0" value={tax} onChange={(e) => setTax(e.target.value)} />
          </Field>
        </div>
        <Field label={tr('الدفع', 'Payment')}>
          <select className={fieldClass} value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map(([value, ar, en]) => <option key={value} value={value}>{tr(`اتدفع كله: ${ar}`, `Paid in full: ${en}`)}</option>)}
            <option value="">{tr('لسه مدفعش (يتسجل مديونية)', 'Not paid yet (recorded as owed)')}</option>
          </select>
        </Field>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
      </div>
    </Drawer>
  )
}
