import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { Ltr } from '../utils/bidi'
import { formatDate } from '../utils/dates'
import { fmtMoney } from '../utils/money'
import { VehicleTag } from '../components/Plate'

const money = fmtMoney

export default function PublicInvoice() {
  const { token } = useParams()
  const [inv, setInv] = useState(null)
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    axios
      .get(`/api/invoices/${token}/`)
      .then((res) => {
        if (!alive) return
        setInv(res.data)
        setState('ready')
      })
      .catch((err) => {
        if (!alive) return
        setError(err?.response?.data?.detail || 'مش قادرين نعرض الفاتورة دي')
        setState('error')
      })
    return () => {
      alive = false
    }
  }, [token])

  if (state === 'loading')
    return <p className="mx-auto max-w-2xl px-4 py-20 text-center text-slate-500 dark:text-slate-400">...</p>

  if (state === 'error')
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold text-slate-800 dark:text-white">{error}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">اتأكد من اللينك اللي وصلك، أو كلّم المركز.</p>
      </div>
    )

  const due = Number(inv.balance) > 0

  return (
    <div dir="rtl" className="mx-auto max-w-3xl px-4 py-8">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .sheet { box-shadow: none !important; border: none !important; margin: 0 !important; padding: 0 !important; }
          .sheet * { color: #111 !important; }
        }
      `}</style>

      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <Link to="/" className="text-sm font-bold text-slate-500 hover:text-plate-700 dark:text-signal-400">
          وهدان موتورز
        </Link>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="rounded-lg bg-signal-500 px-4 py-2 text-sm font-bold text-white hover:bg-signal-600"
          >
            طباعة / حفظ PDF
          </button>
        </div>
      </div>

      <article className="sheet rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">وهدان موتورز</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">مركز صيانة سيارات</p>
          </div>
          <div className="text-start sm:text-end">
            <p className="text-sm font-bold text-slate-900 dark:text-white">فاتورة <Ltr>{inv.number}</Ltr></p>
            <p className="text-xs text-slate-500 dark:text-slate-400">تاريخ الإصدار: {formatDate(inv.issued_at, true)}</p>
            {inv.due_at && <p className="text-xs text-slate-500 dark:text-slate-400">تاريخ الاستحقاق: {formatDate(inv.due_at, true)}</p>}
            {inv.work_order_number && <p className="text-xs text-slate-500 dark:text-slate-400">أمر شغل: <Ltr>{inv.work_order_number}</Ltr></p>}
            <p className="mt-1 inline-block rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {inv.status_label}
            </p>
          </div>
        </header>

        <section className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">العميل</p>
            <p className="text-base font-bold text-slate-900 dark:text-white">{inv.customer_name}</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              <Ltr>{inv.customer_phone}</Ltr>
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">العربية</p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white"><VehicleTag label={inv.vehicle_label} plate={inv.vehicle_plate} size="sm" /></p>
          </div>
        </section>

        <section className="mt-6">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:text-slate-400 dark:border-slate-800">
                <th className="py-2 text-start font-bold">الوصف</th>
                <th className="py-2 text-center font-bold">الكمية</th>
                <th className="py-2 ps-3 text-end font-bold">سعر الوحدة</th>
                <th className="py-2 ps-3 text-end font-bold">الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((line, idx) => (
                <tr key={idx} className="border-b border-slate-100 dark:border-slate-800">
                  <td className="py-2 text-start text-slate-800 dark:text-slate-200">{line.description}</td>
                  <td className="py-2 text-center text-slate-600 dark:text-slate-300">{Number(line.quantity)}</td>
                  <td className="whitespace-nowrap py-2 ps-3 text-end tabular-nums text-slate-600 dark:text-slate-300">{money(line.unit_price)}</td>
                  <td className="whitespace-nowrap py-2 ps-3 text-end font-bold tabular-nums text-slate-900 dark:text-white">{money(line.total)}</td>
                </tr>
              ))}
              {inv.lines.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-center text-sm text-slate-500 dark:text-slate-400">
                    مفيش بنود على الفاتورة
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </section>

        <section className="mt-5 ms-auto w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>قبل الضريبة</span>
            <span>{money(inv.subtotal)}</span>
          </div>
          {Number(inv.tax_amount) > 0 && (
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>الضريبة (<Ltr>{Number(inv.tax_rate)}%</Ltr>)</span>
              <span>{money(inv.tax_amount)}</span>
            </div>
          )}
          {Number(inv.discount) > 0 && (
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>خصم</span>
              <span><Ltr>-{money(inv.discount)}</Ltr></span>
            </div>
          )}
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
            <span>الإجمالي</span>
            <span><Ltr>{money(inv.total)} EGP</Ltr></span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>المدفوع</span>
            <span>{money(inv.amount_paid)}</span>
          </div>
          <div className={`flex justify-between font-bold ${due ? 'text-red-600' : 'text-emerald-600'}`}>
            <span>المتبقي</span>
            <span>{money(inv.balance)}</span>
          </div>
        </section>

        {inv.notes && (
          <section className="mt-6 rounded-xl bg-slate-50 p-3 text-start text-sm text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {inv.notes}
          </section>
        )}

        <footer className="mt-8 border-t border-slate-200 pt-4 text-center text-xs text-slate-500 dark:text-slate-400 dark:border-slate-800">
          شكرًا لتعاملكم مع وهدان موتورز. الفاتورة دي صادرة إلكترونيًا.
        </footer>
      </article>
    </div>
  )
}
