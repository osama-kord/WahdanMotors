import { createPortal } from 'react-dom'
import { formatDate } from '../utils/dates'
import { fmtMoney } from '../utils/money'
import { Num } from '../utils/bidi'
import { useBackClose } from '../utils/backStack'

const METHODS = { cash: ['كاش', 'Cash'], card: ['كارت / فيزا', 'Card'], transfer: ['تحويل بنكي', 'Bank transfer'], wallet: ['محفظة إلكترونية', 'E-wallet'], other: ['أخرى', 'Other'] }

const L = {
  ar: {
    workshop: 'وهدان موتورز',
    tagline: 'مركز صيانة سيارات',
    invoice: 'فاتورة',
    date: 'التاريخ',
    order: 'أمر شغل',
    customer: 'العميل',
    vehicle: 'العربية',
    subtotal: 'قبل الضريبة',
    tax: 'الضريبة',
    discount: 'خصم',
    total: 'الإجمالي',
    paid: 'المدفوع',
    balance: 'المتبقي',
    notes: 'ملحوظات',
    thanks: 'شكرًا لتعاملكم مع وهدان موتورز',
    electronic: 'فاتورة إلكترونية',
    print: 'طباعة',
    close: 'إغلاق',
    status: { draft: 'مسودة', sent: 'مرسلة', paid: 'مدفوعة', void: 'ملغية' },
  },
  en: {
    workshop: 'Wahdan Motors',
    tagline: 'Car maintenance workshop',
    invoice: 'Invoice',
    date: 'Date',
    order: 'Work order',
    customer: 'Customer',
    vehicle: 'Vehicle',
    subtotal: 'Subtotal',
    tax: 'Tax',
    discount: 'Discount',
    total: 'Total',
    paid: 'Paid',
    balance: 'Balance',
    notes: 'Notes',
    thanks: 'Thank you for dealing with Wahdan Motors',
    electronic: 'Electronic invoice',
    print: 'Print',
    close: 'Close',
    status: { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' },
  },
}

// Cashier-style thermal receipt (80mm roll). Rendered in a portal outside #root;
// the injected print style exists only while the receipt is open, so the A4
// public invoice print keeps its normal page size everywhere else.
export default function ThermalReceipt({ inv, isAr = true, onClose }) {
  useBackClose(Boolean(inv), () => onClose?.())
  if (!inv) return null
  const t = L[isAr ? 'ar' : 'en']
  const money = (v) => fmtMoney(v)
  const showBalance = !['draft', 'void'].includes(inv.status)
  const payments = (inv.payments || []).filter((p) => Number(p.amount) > 0 && !p.reversed)

  const row = (label, value, bold = false) => (
    <div className={`flex items-center justify-between gap-2 ${bold ? 'text-[13px] font-extrabold' : 'text-[11px]'}`}>
      <span>{label}</span>
      <bdi dir="ltr">
        <Num>{value}</Num>
      </bdi>
    </div>
  )

  return createPortal(
    <div className="thermal-portal fixed inset-0 z-[80] overflow-y-auto bg-slate-900/60 p-4">
      <style>{`
        @media print {
          @page { size: 80mm auto; margin: 0; }
          body > #root { display: none !important; }
          body { background: #fff !important; }
          .thermal-portal { position: static !important; overflow: visible !important; padding: 0 !important; background: #fff !important; }
          .thermal-receipt { box-shadow: none !important; margin: 0 !important; }
          .thermal-receipt, .thermal-receipt * { color: #000 !important; }
        }
      `}</style>

      <div className="no-print mx-auto mb-3 flex w-[80mm] max-w-full items-center justify-between gap-2">
        <button
          onClick={onClose}
          className="min-h-9 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800"
        >
          {t.close}
        </button>
        <button
          onClick={() => window.print()}
          className="min-h-9 rounded-lg bg-signal-500 px-4 py-2 text-xs font-bold text-white hover:bg-signal-600"
        >
          {t.print}
        </button>
      </div>

      <div dir="rtl" className="thermal-receipt mx-auto bg-white p-[3mm] text-black shadow-xl" style={{ width: '80mm', maxWidth: '100%' }}>
        <p className="text-center text-lg font-extrabold">{t.workshop}</p>
        <p className="mt-0.5 text-center text-[11px]">{t.tagline}</p>
        <p className="mt-0.5 text-center text-[11px] font-bold">{t.status[inv.status] || inv.status_label}</p>

        <div className="my-2 border-t border-dashed border-black" />

        <p className="text-center text-[13px] font-extrabold">
          {t.invoice} <bdi dir="ltr">{inv.number}</bdi>
        </p>
        <div className="mt-1 space-y-0.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span>{t.date}</span>
            <span>{formatDate(inv.issued_at, isAr)}</span>
          </div>
          {inv.work_order_number && (
            <div className="flex items-center justify-between gap-2">
              <span>{t.order}</span>
              <bdi dir="ltr">{inv.work_order_number}</bdi>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span>{t.customer}</span>
            <span className="font-bold">{inv.customer_name}</span>
          </div>
          {inv.vehicle_label && (
            <div className="flex items-center justify-between gap-2">
              <span>{t.vehicle}</span>
              <span>{inv.vehicle_label}</span>
            </div>
          )}
          {inv.customer_phone && (
            <div className="flex items-center justify-between gap-2">
              <span>·</span>
              <bdi dir="ltr">{inv.customer_phone}</bdi>
            </div>
          )}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-1.5">
          {(inv.lines || []).map((line) => (
            <div key={line.id}>
              <p className="text-start text-[11px] font-bold leading-snug">{line.description}</p>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <bdi dir="ltr">
                  <Num>{Number(line.quantity)}</Num> × <Num>{money(line.unit_price)}</Num>
                </bdi>
                <b>
                  <bdi dir="ltr">
                    <Num>{money(line.total)}</Num>
                  </bdi>
                </b>
              </div>
            </div>
          ))}
        </div>

        <div className="my-2 border-t border-dashed border-black" />

        <div className="space-y-0.5">
          {row(t.subtotal, money(inv.subtotal))}
          {Number(inv.tax_amount) > 0 && row(`${t.tax} (${Number(inv.tax_rate)}%)`, money(inv.tax_amount))}
          {Number(inv.discount) > 0 && row(t.discount, `-${money(inv.discount)}`)}
          {row(t.total, `${money(inv.total)} EGP`, true)}
          {row(t.paid, money(inv.amount_paid))}
          {showBalance && row(t.balance, money(inv.balance), Number(inv.balance) > 0)}
        </div>

        {payments.length > 0 && (
          <>
            <div className="my-2 border-t border-dashed border-black" />
            <div className="space-y-0.5">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between gap-2 text-[11px]">
                  <span>
                    {(METHODS[p.method] || [p.method, p.method])[isAr ? 0 : 1]} · {formatDate(p.paid_at, isAr)}
                  </span>
                  <bdi dir="ltr">
                    <Num>{money(p.amount)}</Num>
                  </bdi>
                </div>
              ))}
            </div>
          </>
        )}

        {inv.notes && (
          <>
            <div className="my-2 border-t border-dashed border-black" />
            <p className="text-start text-[11px] leading-snug">
              <b>{t.notes}: </b>
              {inv.notes}
            </p>
          </>
        )}

        <div className="my-2 border-t border-dashed border-black" />
        <p className="text-center text-[11px] font-bold">{t.thanks}</p>
        <p className="mt-0.5 text-center text-[10px]">{t.electronic}</p>
      </div>
    </div>,
    document.body,
  )
}
