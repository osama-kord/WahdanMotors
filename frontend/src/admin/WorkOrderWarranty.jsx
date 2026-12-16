import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { askText } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { formatDate } from '../utils/dates'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const btn = 'min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'

const T = {
  ar: {
    title: 'الضمان وما بعد البيع', own: 'ضمانات الشغل ده', ownNone: 'مفيش ضمان على الشغل ده. حدد مدة الضمان على البند أو القطعة قبل التسليم.',
    start: 'من', end: 'لحد', origin: 'شكوى متكررة على أمر شغل سابق؟', pick: 'اختار أمر الشغل السابق', link: 'اربط', unlink: 'افصل',
    linked: 'مربوط بـ', covered: 'مغطى بالضمان', inPeriod: 'جوه مدة الضمان', notCovered: 'برا الضمان', noOrigin: 'مش مربوط بأمر سابق',
    claim: 'مطالبة ضمان', claimOn: 'الضمان', complaint: 'الشكوى', open: 'سجّل المطالبة', accept: 'اقبل', reject: 'ارفض',
    reasonQ: 'سبب القرار:', decision: 'القرار', noClaims: 'مفيش مطالبات', active: 'ساري', expired: 'منتهي',
    inside: 'داخل الضمان', outside: 'خارج الضمان', error: 'حصلت مشكلة، جرّب تاني', byAdmin: 'القرار للمدير',
    linkedOk: 'اتربط بأمر الشغل السابق', unlinkedOk: 'اتفصل عن أمر الشغل السابق', claimOk: 'اتسجلت مطالبة الضمان',
    acceptedOk: 'المطالبة اتقبلت', rejectedOk: 'المطالبة اترفضت', rejectTitle: 'سبب الرفض', acceptTitle: 'قبول المطالبة',
    acceptExceptionTitle: 'سبب القبول (استثناء)', reasonLabel: 'السبب',
    quoteHint: 'الشغل ده جاي من مقايسة، فمينفعش يتضاف عليه بند أو قطعة من هنا، ومقايسته مفيهاش خانة ضمان. الضمان على قطع الغيار بيتحدد من «مدة الضمان» المسجلة على القطعة نفسها في تبويب قطع الغيار، وبيتسجل لما العربية تتسلّم.',
  },
  en: {
    title: 'Warranty and after-sales', own: 'Warranties on this job', ownNone: 'No warranty on this job. Set a warranty period on a line or part before handover.',
    start: 'From', end: 'To', origin: 'Repeat complaint on an earlier work order?', pick: 'Pick the earlier work order', link: 'Link', unlink: 'Unlink',
    linked: 'Linked to', covered: 'Covered by warranty', inPeriod: 'Within warranty period', notCovered: 'Not covered', noOrigin: 'Not linked to an earlier order',
    claim: 'Warranty claim', claimOn: 'Warranty', complaint: 'Complaint', open: 'Record claim', accept: 'Accept', reject: 'Reject',
    reasonQ: 'Reason for the decision:', decision: 'Decision', noClaims: 'No claims', active: 'Active', expired: 'Expired',
    inside: 'Within warranty', outside: 'Outside warranty', error: 'Something went wrong, try again', byAdmin: 'Admin decides',
    linkedOk: 'Linked to the earlier work order', unlinkedOk: 'Unlinked from the earlier work order', claimOk: 'Warranty claim recorded',
    acceptedOk: 'Claim accepted', rejectedOk: 'Claim rejected', rejectTitle: 'Reason for rejecting', acceptTitle: 'Accept the claim',
    acceptExceptionTitle: 'Reason for accepting (exception)', reasonLabel: 'Reason',
    quoteHint: 'This job came from a quotation, so lines and parts cannot be added here, and quotation lines have no warranty field. Warranty on parts comes from the warranty days saved on the part itself (Parts tab) and is recorded at handover.',
  },
}

export default function WorkOrderWarranty({ order, isAdmin, onChanged }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [d, setD] = useState(null)
  const [candidates, setCandidates] = useState([])
  const [originId, setOriginId] = useState('')
  const [claim, setClaim] = useState({ warranty: '', complaint: '' })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const closed = order.status === 'delivered' || order.status === 'cancelled'
  const load = useCallback(() => {
    api.get(`/admin/work-orders/${order.id}/warranty/`).then((r) => setD(r.data)).catch(() => setD(null))
  }, [order.id])
  useEffect(() => { load() }, [load, order.status, order.origin_work_order])
  useEffect(() => {
    api.get('/admin/work-orders/').then((r) => {
      const rows = r.data.results || r.data
      setCandidates(rows.filter((w) => w.customer === order.customer && w.status === 'delivered' && w.id !== order.id))
    }).catch(() => {})
  }, [order.id, order.customer])
  const fail = (e) => setNotice(e?.response?.data?.detail || apiErrorMessage(e, L.error))
  const link = async (origin) => {
    try { await api.post(`/admin/work-orders/${order.id}/link-origin/`, { origin }); setNotice(origin ? L.linkedOk : L.unlinkedOk, 'success'); setOriginId(''); load(); onChanged?.() } catch (e) { fail(e) }
  }
  const openClaim = async () => {
    try {
      await api.post(`/admin/work-orders/${order.id}/warranty-claims/`, claim)
      setClaim({ warranty: '', complaint: '' }); setNotice(L.claimOk, 'success'); load(); onChanged?.()
    } catch (e) { fail(e) }
  }
  const decide = async (c, decision) => {
    const reject = decision === 'rejected'
    const exception = !reject && !c.within_warranty
    const reason = await askText({
      title: reject ? L.rejectTitle : exception ? L.acceptExceptionTitle : L.acceptTitle,
      label: L.reasonLabel,
      optional: !(reject || exception),
    })
    if (reason === null) return
    try { await api.post(`/admin/warranty-claims/${c.id}/decide/`, { decision, reason }); setNotice(reject ? L.rejectedOk : L.acceptedOk, 'success'); load(); onChanged?.() } catch (e) { fail(e) }
  }
  if (!d) return null
  const tone = { covered: 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200', in_period: 'bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200', not_covered: 'bg-red-50 text-red-900 dark:bg-red-950 dark:text-red-200', no_origin: 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-300' }[d.status]
  const label = { covered: L.covered, in_period: L.inPeriod, not_covered: L.notCovered, no_origin: L.noOrigin }[d.status]
  return (
    <div className="mt-5 rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900" data-testid="wo-warranty">
      <h4 className="text-sm font-extrabold">{L.title}</h4>
      <div className="mt-2">
        <p className="text-xs font-bold text-slate-500">{L.own}</p>
        {d.own_warranties.length === 0 ? (
          <>
            {!(order.quotation && !closed) && <p className="text-xs text-slate-500">{L.ownNone}</p>}
            {order.quotation && !closed && <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-900 dark:bg-blue-950 dark:text-blue-200">{L.quoteHint}</p>}
          </>
        ) : (
          <ul className="mt-1 text-xs">
            {d.own_warranties.map((w) => (
              <li key={w.id} className="flex flex-wrap justify-between gap-2 py-1">
                <b>{w.description}</b>
                <span>{L.start} {formatDate(w.start_date, isAr)} · {L.end} {formatDate(w.end_date, isAr)} · {w.active ? L.active : L.expired}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
        <p className="text-xs font-bold text-slate-500">{L.origin}</p>
        {d.origin ? (
          <p className="mt-1 text-sm">{L.linked} <b>{d.origin.number}</b>{!closed && <button className={`${btn} ms-2`} onClick={() => link(null)}>{L.unlink}</button>}</p>
        ) : !closed ? (
          <div className="mt-1 flex flex-wrap gap-2">
            <select className={`${inputClass} sm:w-64`} value={originId} onChange={(e) => setOriginId(e.target.value)} aria-label="origin">
              <option value="">{L.pick}</option>
              {candidates.map((w) => <option key={w.id} value={w.id}>{w.number}</option>)}
            </select>
            <button className={btn} disabled={!originId} onClick={() => link(originId)}>{L.link}</button>
          </div>
        ) : <p className="text-xs text-slate-500">{L.noOrigin}</p>}
        {d.origin && (
          <p className={`mt-2 rounded-lg px-3 py-2 text-xs font-bold ${tone}`}>{label}: {d.message}</p>
        )}
        {d.origin && d.warranties.length > 0 && (
          <ul className="mt-2 text-xs">
            {d.warranties.map((w) => <li key={w.id} className="py-0.5">{w.description}: <span dir="ltr">{w.start_date} → {w.end_date}</span> · {w.active ? L.inside : L.outside}</li>)}
          </ul>
        )}
      </div>
      {d.origin && (
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-500">{L.claim}</p>
          {(d.claims || []).length === 0 && <p className="text-xs text-slate-500">{L.noClaims}</p>}
          {(d.claims || []).map((c) => (
            <div key={c.id} className="mt-1 rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900">
              <b>{c.warranty_description}</b> · {c.within_warranty ? L.inside : L.outside} · {L.decision}: <b>{c.decision_label}</b>
              {c.reason && <span> · {c.reason}</span>}
              {c.decision === 'pending' && (isAdmin ? (
                <span className="ms-2 inline-flex gap-2">
                  <button className={btn} onClick={() => decide(c, 'accepted')}>{L.accept}</button>
                  <button className={btn} onClick={() => decide(c, 'rejected')}>{L.reject}</button>
                </span>
              ) : <span className="ms-2 text-slate-500">{L.byAdmin}</span>)}
            </div>
          ))}
          {!closed && d.warranties.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              <select className={`${inputClass} sm:w-56`} value={claim.warranty} onChange={(e) => setClaim({ ...claim, warranty: e.target.value })} aria-label="claim-warranty">
                <option value="">{L.claimOn}</option>
                {d.warranties.map((w) => <option key={w.id} value={w.id}>{w.description}</option>)}
              </select>
              <input className={`${inputClass} sm:w-64`} placeholder={L.complaint} value={claim.complaint} onChange={(e) => setClaim({ ...claim, complaint: e.target.value })} />
              <button className={btn} disabled={!claim.warranty} onClick={openClaim}>{L.open}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
