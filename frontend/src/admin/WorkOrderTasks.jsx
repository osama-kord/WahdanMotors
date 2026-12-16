import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import FormActions from '../components/FormActions'
import { showToast } from '../components/Toast'
import DateSelect from '../components/DateSelect'
import TimeSelect from './TimeSelect'
import { formatDateTime, dateSelectLabels } from '../utils/dates'
import { Num } from '../utils/bidi'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const btn = 'min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'

const T = {
  ar: {
    tasks: 'المهام والفنيين', none: 'مفيش مهام لسه', title: 'المهمة', assignees: 'الفنيين', responsible: 'المسؤول',
    due: 'الموعد المطلوب', add: 'إضافة مهمة', start: 'ابدأ', finish: 'خلّصت', cancel: 'إلغاء المهمة', reopen: 'إعادة فتح',
    started: 'بدأت', finished: 'خلصت', overdue: 'متأخرة', mins: 'دقيقة', technician: 'الفني (سجل)', noneTech: 'من غير فني',
    quality: 'مراجعة الجودة قبل التسليم', noReview: 'لسه مفيش مراجعة. التسليم محتاج مراجعة «مقبول».', pass: 'مقبول', fail: 'مرفوض',
    notes: 'ملاحظات', submit: 'سجّل المراجعة', last: 'آخر مراجعة', pickResp: 'اختار المسؤول', error: 'حصلت مشكلة، جرّب تاني',
    addedTask: 'المهمة اتضافت', statusSaved: 'اتحدّثت حالة المهمة', reviewSaved: 'اتسجلت مراجعة الجودة', techSaved: 'اتحدّث الفني المسؤول',
  },
  en: {
    tasks: 'Tasks and technicians', none: 'No tasks yet', title: 'Task', assignees: 'Technicians', responsible: 'Responsible',
    due: 'Due', add: 'Add task', start: 'Start', finish: 'Finish', cancel: 'Cancel task', reopen: 'Reopen',
    started: 'Started', finished: 'Finished', overdue: 'Overdue', mins: 'min', technician: 'Technician (record)', noneTech: 'No technician',
    quality: 'Quality review before handover', noReview: 'No review yet. Handover needs a passing review.', pass: 'Pass', fail: 'Fail',
    notes: 'Notes', submit: 'Record review', last: 'Last review', pickResp: 'Pick responsible', error: 'Something went wrong, try again',
    addedTask: 'Task added', statusSaved: 'Task status updated', reviewSaved: 'Quality review recorded', techSaved: 'Responsible technician updated',
  },
}


export default function WorkOrderTasks({ order, isAdmin, onChanged }) {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const isAr = i18n.language === 'ar'
  const fmt = (v) => (v ? formatDateTime(v, isAr) : '')
  const [techs, setTechs] = useState([])
  const [tasks, setTasks] = useState([])
  const [form, setForm] = useState({ title: '', assignees: [], responsible: '', due_at: '' })
  const [review, setReview] = useState({ result: 'pass', notes: '' })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const closed = ['delivered', 'cancelled'].includes(order.status)

  const load = useCallback(() => {
    api.get(`/admin/tasks/?work_order=${order.id}`).then((r) => setTasks(r.data)).catch(() => {})
  }, [order.id])
  useEffect(() => {
    load()
    api.get('/admin/technicians/').then((r) => setTechs(r.data)).catch(() => {})
  }, [load])

  const run = async (fn) => {
    setNotice('')
    try {
      await fn()
      load()
      onChanged?.()
    } catch (err) {
      const d = err?.response?.data
      const first = d && typeof d === 'object' ? Object.values(d).flat()[0] : null
      setNotice(d?.detail || (typeof first === 'string' ? first : '') || apiErrorMessage(err, L.error))
    }
  }

  const activeTechs = techs.filter((t) => t.status === 'active')
  const toggle = (id) =>
    setForm((f) => ({ ...f, assignees: f.assignees.includes(id) ? f.assignees.filter((x) => x !== id) : [...f.assignees, id] }))

  const addTask = (e) => {
    e.preventDefault()
    if (!form.title.trim()) return
    run(async () => {
      const body = { title: form.title, assignees: form.assignees }
      if (form.responsible) body.responsible = Number(form.responsible)
      if (form.due_at) body.due_at = form.due_at
      await api.post(`/admin/work-orders/${order.id}/tasks/`, body)
      setForm({ title: '', assignees: [], responsible: '', due_at: '' })
      setNotice(L.addedTask, 'success')
    })
  }
  const setStatus = (t, status) => run(async () => { await api.post(`/admin/tasks/${t.id}/status/`, { status }); setNotice(L.statusSaved, 'success') })
  const submitReview = (e) => {
    e.preventDefault()
    run(async () => {
      await api.post(`/admin/work-orders/${order.id}/quality/`, review)
      setReview({ result: 'pass', notes: '' })
      setNotice(L.reviewSaved, 'success')
    })
  }

  return (
    <div className="mt-5 rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900">
      <h4 className="text-sm font-extrabold">{L.tasks}</h4>

      <div className="mt-2">
        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.technician}</label>
        <select
          className={`${inputClass} sm:w-64`}
          value={order.technician_ref || ''}
          disabled={order.status === 'delivered'}
          onChange={(e) => run(async () => { await api.patch(`/admin/work-orders/${order.id}/`, { technician_ref: e.target.value ? Number(e.target.value) : null }); setNotice(L.techSaved, 'success') })}
        >
          <option value="">{L.noneTech}</option>
          {techs.filter((t) => t.status === 'active' || t.id === order.technician_ref).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      <div className="mt-3 grid gap-2">
        {tasks.length === 0 && <p className="text-xs text-slate-500">{L.none}</p>}
        {tasks.map((t) => (
          <div key={t.id} className="rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-40 flex-1 font-semibold">{t.title}</span>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold dark:bg-slate-800">{t.status_label}</span>
              {t.is_overdue && <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">{L.overdue}</span>}
            </div>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
              {L.responsible}: <b>{t.responsible_name || '—'}</b>
              {t.assignee_list.length > 1 && ` · ${t.assignee_list.map((a) => a.name).join('، ')}`}
              {t.due_at && <> · {L.due}: <span className="whitespace-nowrap">{fmt(t.due_at)}</span></>}
              {t.started_at && <> · {L.started}: <span className="whitespace-nowrap">{fmt(t.started_at)}</span></>}
              {t.finished_at && <> · {L.finished}: <span className="whitespace-nowrap">{fmt(t.finished_at)}</span></>}
              {t.duration_minutes != null && <> (<Num>{t.duration_minutes}</Num> {L.mins})</>}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {t.status === 'pending' && <button className={btn} onClick={() => setStatus(t, 'in_progress')}>{L.start}</button>}
              {t.status === 'in_progress' && <button className={btn} onClick={() => setStatus(t, 'done')}>{L.finish}</button>}
              {['pending', 'in_progress'].includes(t.status) && <button className="text-xs text-red-600 underline" onClick={() => setStatus(t, 'cancelled')}>{L.cancel}</button>}
              {t.status === 'done' && isAdmin && <button className={btn} onClick={() => setStatus(t, 'in_progress')}>{L.reopen}</button>}
            </div>
          </div>
        ))}
      </div>

      {!closed && (
        <form onSubmit={addTask} className="mt-3 grid gap-2 rounded-lg bg-slate-50 p-2 dark:bg-slate-900">
          <input className={inputClass} placeholder={L.title} aria-label={L.title} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="flex flex-wrap gap-3 text-xs">
            <span className="font-bold">{L.assignees}:</span>
            {activeTechs.map((t) => (
              <label key={t.id} className="flex items-center gap-1">
                <input type="checkbox" checked={form.assignees.includes(t.id)} onChange={() => toggle(t.id)} /> {t.name}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label={L.responsible} className={`${inputClass} sm:w-48`} value={form.responsible} onChange={(e) => setForm({ ...form, responsible: e.target.value })}>
              <option value="">{L.pickResp}</option>
              {activeTechs.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="w-full sm:w-auto">
              <DateSelect
                value={form.due_at ? form.due_at.slice(0, 10) : ''}
                onChange={(v) => setForm({ ...form, due_at: v ? `${v}T${form.due_at ? form.due_at.slice(11, 16) : '17:00'}` : '' })}
                isAr={isAr}
                labels={dateSelectLabels(isAr)}
                minYear={new Date().getFullYear() - 1}
                maxYear={new Date().getFullYear() + 2}
                className="w-full sm:w-72"
              />
              <div className="mt-1"><TimeSelect value={form.due_at ? form.due_at.slice(11, 16) : '17:00'} isAr={isAr} label={L.due}
                onChange={(v) => setForm({ ...form, due_at: `${form.due_at ? form.due_at.slice(0, 10) : new Date().toISOString().slice(0, 10)}T${v}` })} /></div>
            </div>
            <FormActions><button className="min-h-10 rounded-xl bg-plate-700 px-4 text-xs font-bold text-white dark:bg-band dark:text-slate-950">{L.add}</button></FormActions>
          </div>
        </form>
      )}

      <h4 className="mt-5 text-sm font-extrabold">{L.quality}</h4>
      {order.quality ? (
        <p className={`mt-2 rounded-lg px-3 py-2 text-xs font-bold ${order.quality.result === 'pass' ? 'bg-emerald-50 text-emerald-900' : 'bg-red-50 text-red-900'}`}>
          {L.last}: {order.quality.result_label} · <span className="whitespace-nowrap">{fmt(order.quality.reviewed_at)}</span>{order.quality.notes ? ` · ${order.quality.notes}` : ''}
        </p>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{L.noReview}</p>
      )}
      {!closed && (
        <form onSubmit={submitReview} className="mt-2 flex flex-wrap gap-2">
          <select aria-label="result" className={`${inputClass} sm:w-36`} value={review.result} onChange={(e) => setReview({ ...review, result: e.target.value })}>
            <option value="pass">{L.pass}</option>
            <option value="fail">{L.fail}</option>
          </select>
          <input className={`${inputClass} flex-1`} placeholder={L.notes} aria-label={L.notes} value={review.notes} onChange={(e) => setReview({ ...review, notes: e.target.value })} />
          <FormActions className="w-full"><button className="min-h-10 rounded-xl bg-plate-700 px-4 text-xs font-bold text-white dark:bg-band dark:text-slate-950">{L.submit}</button></FormActions>
        </form>
      )}
    </div>
  )
}
