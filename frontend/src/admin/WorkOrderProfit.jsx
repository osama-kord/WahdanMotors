import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { Num } from '../utils/bidi'
import { fmtMoney } from '../utils/money'

const n = fmtMoney

export default function WorkOrderProfit({ order }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [d, setD] = useState(null)
  const sig = `${order.id}-${order.status}-${order.subtotal}-${(order.part_usages || []).length}`
  useEffect(() => {
    api.get(`/admin/work-orders/${order.id}/profit/`).then((r) => setD(r.data)).catch(() => setD(null))
  }, [sig, order.id])
  if (!d) return null
  const cell = 'rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-900'
  return (
    <div className="mt-5 rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900" data-testid="wo-profit">
      <h4 className="text-sm font-extrabold">{isAr ? 'ربح أمر الشغل (للمدير)' : 'Work order profit (admin)'}</h4>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className={cell}>{isAr ? 'الإيراد' : 'Revenue'}<b className="block text-sm"><Num>{n(d.revenue)}</Num></b></div>
        <div className={cell}>{isAr ? 'تكلفة القطع' : 'Parts cost'}<b className="block text-sm"><Num>{n(d.parts_cost)}</Num></b></div>
        <div className={cell}>{isAr ? 'مصروفات مرتبطة' : 'Linked expenses'}<b className="block text-sm"><Num>{n(d.linked_expenses)}</Num></b></div>
        <div className={`${cell} ${Number(d.net_profit) < 0 ? 'text-red-700' : 'text-emerald-700'}`}>{isAr ? 'صافي الربح' : 'Net profit'}<b className="block text-sm"><Num>{n(d.net_profit)}</Num></b></div>
      </div>
    </div>
  )
}
