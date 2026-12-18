import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { fmtMoney } from '../utils/money'

import { Ltr } from '../utils/bidi'
import { formatDateTimeISO } from '../utils/dates'
import { VehicleTag } from '../components/Plate'
import PhotoGrid from '../components/PhotoGrid'
const money = (v) => Number(v || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })
const KIND = { labor: 'أجرة', part: 'قطعة غيار' }

export default function PublicQuotation() {
  const { token } = useParams()
  const [q, setQ] = useState(null)
  const [state, setState] = useState('loading')
  const [error, setError] = useState('')
  const [choice, setChoice] = useState({})
  const [saving, setSaving] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(
    () =>
      axios
        .get(`/api/quotations/${token}/`)
        .then((res) => {
          setQ(res.data)
          setState('ready')
        })
        .catch((err) => {
          setError(err?.response?.data?.detail || 'مش قادرين نعرض المقايسة دي')
          setState('error')
        }),
    [token],
  )
  useEffect(() => {
    load()
  }, [load])

  if (state === 'loading') return <p className="mx-auto max-w-2xl px-4 py-20 text-center text-slate-500 dark:text-slate-400">...</p>
  if (state === 'error')
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold text-slate-800 dark:text-white">{error}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">اتأكد من اللينك اللي وصلك، أو كلّم المركز.</p>
      </div>
    )

  const pending = q.lines.filter((l) => l.decision === 'pending')
  const chosen = pending.filter((l) => choice[l.id])
  const submit = async () => {
    setSaving(true)
    setError('')
    try {
      const res = await axios.post(`/api/quotations/${token}/decide/`, {
        decisions: chosen.map((l) => ({ line: l.id, decision: choice[l.id], note })),
      })
      setQ(res.data)
      setChoice({})
    } catch (err) {
      setError(err?.response?.data?.detail || 'حصلت مشكلة، جرّب تاني')
    } finally {
      setSaving(false)
    }
  }
  const pick = (id, value) => setChoice((c) => ({ ...c, [id]: c[id] === value ? undefined : value }))
  const badge = {
    pending: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    approved: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    rejected: 'bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300',
  }

  return (
    <div dir="rtl" className="mx-auto max-w-3xl px-4 py-8">
      <div className="no-print mb-4">
        <Link to="/" className="text-sm font-bold text-slate-500 hover:text-plate-700 dark:text-signal-400">وهدان موتورز</Link>
      </div>
      <article className="print-doc rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">مقايسة <Ltr>{q.number}</Ltr></h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">النسخة {q.version}</p>
          </div>
          <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">{q.status_label}</span>
        </header>

        {q.superseded && (
          <div className="mt-4 rounded-xl bg-amber-100 p-3 text-sm font-bold text-amber-900">
            دي نسخة قديمة من المقايسة.{' '}
            {q.latest_token ? <Link className="underline" to={`/quote/${q.latest_token}`}>افتح النسخة الأحدث</Link> : 'اطلب من المركز اللينك الجديد.'}
          </div>
        )}

        <section className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">العميل</p>
            <p className="font-bold text-slate-900 dark:text-white">{q.customer_name}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">العربية</p>
            <p className="mt-1 font-bold text-slate-900 dark:text-white"><VehicleTag label={q.vehicle_label} plate={q.vehicle_plate} size="sm" /></p>
          </div>
        </section>
        {q.notes && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">{q.notes}</p>}

        {q.photos?.length > 0 && (
          <section className="mt-5">
            <h2 className="mb-2 text-sm font-extrabold text-slate-900 dark:text-white">صور المشكلة من المركز</h2>
            <PhotoGrid photos={q.photos} />
          </section>
        )}

        <ul className="mt-5 grid gap-3">
          {q.lines.map((l) => {
            const current = l.decision === 'pending' ? choice[l.id] : l.decision
            return (
              <li key={l.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">
                      <span className="me-2 rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-800">{KIND[l.kind]}</span>
                      {l.description}
                    </p>
                    {l.details && <p className="text-sm text-slate-600 dark:text-slate-300">{l.details}</p>}
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400"><Ltr>{Number(l.quantity)} × {money(l.unit_price)}</Ltr></p>
                  </div>
                  <p className="font-extrabold text-slate-900 dark:text-white"><Ltr>{money(l.total)} EGP</Ltr></p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {l.decision === 'pending' && q.can_decide ? (
                    <div className="no-print flex flex-wrap items-center gap-2">
                      <button onClick={() => pick(l.id, 'approved')} aria-pressed={current === 'approved'} className={`min-h-11 rounded-xl px-4 text-sm font-bold ${current === 'approved' ? 'bg-emerald-700 text-white' : 'border border-slate-300 dark:border-slate-700 dark:text-white'}`}>موافق</button>
                      <button onClick={() => pick(l.id, 'rejected')} aria-pressed={current === 'rejected'} className={`min-h-11 rounded-xl px-4 text-sm font-bold ${current === 'rejected' ? 'bg-red-700 text-white' : 'border border-slate-300 dark:border-slate-700 dark:text-white'}`}>مرفوض</button>
                    </div>
                  ) : (
                    <span className={`rounded-lg px-2 py-1 text-xs font-bold ${badge[l.decision]}`}>
                      {l.decision_label}
                      {l.decided_at && ` · ${formatDateTimeISO(l.decided_at, true)}`}
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>

        <section className="mt-5 ms-auto w-full max-w-xs space-y-1.5 text-sm">
          <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>الأجرة</span><span>{money(q.labor_total)}</span></div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300"><span>قطع الغيار</span><span>{money(q.parts_total)}</span></div>
          <div className="flex justify-between border-t border-slate-200 pt-1.5 text-base font-extrabold text-slate-900 dark:border-slate-800 dark:text-white"><span>الإجمالي</span><span><Ltr>{money(q.total)} EGP</Ltr></span></div>
          <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400"><span>المعتمد</span><span>{money(q.approved_total)}</span></div>
        </section>

        {q.can_decide && (
          <section className="no-print mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ملاحظة للمركز (اختياري)" className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            <button onClick={submit} disabled={saving || chosen.length === 0} className="mt-3 min-h-11 w-full rounded-lg bg-signal-500 px-4 text-sm font-bold text-white hover:bg-signal-600 disabled:opacity-50">
              {saving ? '...' : `تأكيد قراري (${chosen.length})`}
            </button>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">قرارك على كل بند بيتسجل بتاريخه ومينفعش يتغيّر من هنا بعد التأكيد. لو محتاج تغيير كلّم المركز.</p>
          </section>
        )}
        {error && <p className="no-print mt-3 text-sm font-semibold text-red-700 dark:text-red-400">{error}</p>}
        {!q.can_decide && !q.superseded && pending.length === 0 && (
          <p className="mt-5 text-center text-sm font-bold text-emerald-700 dark:text-emerald-400">شكرًا، قراراتك اتسجلت عند المركز.</p>
        )}
      </article>
    </div>
  )
}
