import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { askText } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { formatDate } from '../utils/dates'
import { Num } from '../utils/bidi'

const btn = 'min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'

const T = {
  ar: {
    subtitle: 'الضمانات السارية، ومطالبات الضمان وقرار المدير.', claims: 'المطالبات', warranties: 'الضمانات',
    pending: 'لسه متقرّرش', all: 'كل المطالبات', activeOnly: 'السارية بس', allW: 'كلها', accept: 'اقبل', reject: 'ارفض',
    reasonQ: 'سبب القرار:', none: 'مفيش بيانات', from: 'من', to: 'لحد', left: 'فاضل', days: 'يوم', error: 'حصلت مشكلة، جرّب تاني',
    inside: 'داخل الضمان', outside: 'خارج الضمان', byAdmin: 'القرار للمدير', active: 'ساري', expired: 'منتهي',
  },
  en: {
    subtitle: 'Active warranties, warranty claims and the admin decision.', claims: 'Claims', warranties: 'Warranties',
    pending: 'Pending', all: 'All claims', activeOnly: 'Active only', allW: 'All', accept: 'Accept', reject: 'Reject',
    reasonQ: 'Reason for the decision:', none: 'No data', from: 'From', to: 'To', left: 'left', days: 'days', error: 'Something went wrong, try again',
    inside: 'Within warranty', outside: 'Outside warranty', byAdmin: 'Admin decides', active: 'Active', expired: 'Expired',
  },
}

export default function WarrantyPanel({ isAdmin }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [claims, setClaims] = useState([])
  const [warr, setWarr] = useState([])
  const [onlyPending, setOnlyPending] = useState(true)
  const [onlyActive, setOnlyActive] = useState(true)
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const load = useCallback(() => {
    api.get('/admin/warranty-claims/', { params: onlyPending ? { decision: 'pending' } : {} }).then((r) => setClaims(r.data)).catch(() => {})
    api.get('/admin/warranties/', { params: onlyActive ? { active: 1 } : {} }).then((r) => setWarr(r.data)).catch(() => {})
  }, [onlyPending, onlyActive])
  useEffect(() => { load() }, [load])
  const decide = async (id, decision) => {
    const reason = await askText({ title: L.reasonQ.replace(/:$/, ''), label: L.reasonQ.replace(/:$/, ''), optional: true })
    if (reason === null) return
    try { await api.post(`/admin/warranty-claims/${id}/decide/`, { decision, reason }); setNotice(''); load() } catch (e) { setNotice(e?.response?.data?.detail || apiErrorMessage(e, L.error)) }
  }
  return (
    <div>
      <p className="text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>
      <div className="mt-4 flex items-center gap-2">
        <h4 className="text-sm font-extrabold">{L.claims}</h4>
        <button className={btn} onClick={() => setOnlyPending(!onlyPending)}>{onlyPending ? L.pending : L.all}</button>
      </div>
      <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {claims.length === 0 && <li className="py-3 text-slate-500">{L.none}</li>}
        {claims.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span>
              <b>{c.work_order_number}</b> ← {c.origin_number} · {c.warranty_description}
              <span className="ms-2 text-xs text-slate-500">{c.within_warranty ? L.inside : L.outside} · {c.decision_label}{c.reason ? ` · ${c.reason}` : ''}</span>
            </span>
            {c.decision === 'pending' && (isAdmin ? (
              <span className="flex gap-2">
                <button className={btn} onClick={() => decide(c.id, 'accepted')}>{L.accept}</button>
                <button className={btn} onClick={() => decide(c.id, 'rejected')}>{L.reject}</button>
              </span>
            ) : <span className="text-xs text-slate-500">{L.byAdmin}</span>)}
          </li>
        ))}
      </ul>
      <div className="mt-6 flex items-center gap-2">
        <h4 className="text-sm font-extrabold">{L.warranties}</h4>
        <button className={btn} onClick={() => setOnlyActive(!onlyActive)}>{onlyActive ? L.activeOnly : L.allW}</button>
      </div>
      <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-800">
        {warr.length === 0 && <li className="py-3 text-slate-500">{L.none}</li>}
        {warr.map((w) => (
          <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{w.work_order_number}</b> · {w.customer_name} · {w.description}</span>
            <span className="text-xs text-slate-500">{formatDate(w.start_date, isAr)} → {formatDate(w.end_date, isAr)} · {w.active ? <><Num>{w.days_left}</Num> {L.days} {L.left}</> : L.expired}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
