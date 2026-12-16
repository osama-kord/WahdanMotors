import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import DateSelect from '../components/DateSelect'
import { formatDate, formatDateTime, dateSelectLabels } from '../utils/dates'
import { Num } from '../utils/bidi'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const btn = 'min-h-9 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'

const SPEC = { general: 'عام', mechanic: 'ميكانيكا', electric: 'كهرباء', body: 'سمكرة ودهان', ac: 'تكييف', diagnostic: 'فحص وكمبيوتر', tyres: 'كاوتش وبطاريات' }
const SPEC_EN = { general: 'General', mechanic: 'Mechanic', electric: 'Electrical', body: 'Body and paint', ac: 'A/C', diagnostic: 'Diagnostics', tyres: 'Tyres and batteries' }
const STAT = { active: 'شغال', on_leave: 'في أجازة', inactive: 'مش شغال' }
const STAT_EN = { active: 'Active', on_leave: 'On leave', inactive: 'Inactive' }

const T = {
  ar: {
    subtitle: 'سجل الفنيين، المهام المسندة ليهم، المتأخر، وإنتاجية كل فني.',
    techs: 'الفنيين', name: 'الاسم', phone: 'التليفون', specialty: 'التخصص', status: 'الحالة', add: 'إضافة فني', save: 'حفظ',
    edit: 'تعديل', open: 'مهام مفتوحة', overdue: 'متأخرة', overdueTitle: 'المهام المتأخرة', noOverdue: 'مفيش مهام متأخرة',
    productivity: 'الإنتاجية', from: 'من', to: 'إلى', done: 'خلصت', avg: 'متوسط الوقت (دقيقة)', onTime: 'في الميعاد',
    late: 'متأخر', adminOnly: 'الإنتاجية للمدير بس', empty: 'مفيش فنيين لسه', error: 'حصلت مشكلة، جرّب تاني', wo: 'أمر', due: 'الموعد',
    delete: 'حذف', cancel: 'إلغاء', pct: 'الالتزام', addedTech: 'الفني اتضاف', savedTech: 'اتحفظ',
  },
  en: {
    subtitle: 'Technician records, assigned tasks, overdue work and productivity per technician.',
    techs: 'Technicians', name: 'Name', phone: 'Phone', specialty: 'Specialty', status: 'Status', add: 'Add technician', save: 'Save',
    edit: 'Edit', open: 'Open tasks', overdue: 'Overdue', overdueTitle: 'Overdue tasks', noOverdue: 'No overdue tasks',
    productivity: 'Productivity', from: 'From', to: 'To', done: 'Done', avg: 'Avg time (min)', onTime: 'On time',
    late: 'Late', adminOnly: 'Productivity is for the admin only', empty: 'No technicians yet', error: 'Something went wrong, try again', wo: 'Order', due: 'Due',
    delete: 'Delete', cancel: 'Cancel', pct: 'On-time %', addedTech: 'Technician added', savedTech: 'Saved',
  },
}
const blank = { name: '', phone: '', specialty: 'general', status: 'active', notes: '' }

export default function TechniciansPanel({ isAdmin }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const spec = isAr ? SPEC : SPEC_EN
  const stat = isAr ? STAT : STAT_EN
  const [list, setList] = useState([])
  const [late, setLate] = useState([])
  const [prod, setProd] = useState(null)
  const [range, setRange] = useState({ from: '', to: '' })
  const [form, setForm] = useState(blank)
  const [editing, setEditing] = useState(null)
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line

  const load = useCallback(() => {
    api.get('/admin/technicians/').then((r) => setList(r.data)).catch(() => {})
    api.get('/admin/tasks/?overdue=1').then((r) => setLate(r.data)).catch(() => {})
    if (isAdmin) {
      const q = new URLSearchParams()
      if (range.from) q.set('from', range.from)
      if (range.to) q.set('to', range.to)
      api.get(`/admin/technicians/productivity/?${q}`).then((r) => setProd(r.data)).catch(() => {})
    }
  }, [isAdmin, range])
  useEffect(() => { load() }, [load])

  const run = async (fn) => {
    setNotice('')
    try {
      await fn()
      load()
    } catch (err) {
      const d = err?.response?.data
      const first = d && typeof d === 'object' ? Object.values(d).flat()[0] : null
      setNotice(d?.detail || (typeof first === 'string' ? first : '') || apiErrorMessage(err, L.error))
    }
  }
  const submit = (e) => {
    e.preventDefault()
    run(async () => {
      if (editing) await api.patch(`/admin/technicians/${editing}/`, form)
      else await api.post('/admin/technicians/', form)
      setNotice(editing ? L.savedTech : L.addedTech, 'success')
      setForm(blank)
      setEditing(null)
    })
  }
  const startEdit = (t) => {
    setEditing(t.id)
    setForm({ name: t.name, phone: t.phone, specialty: t.specialty, status: t.status, notes: t.notes })
  }

  return (
    <section>
      <p className="text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>

      <h3 className="mt-5 text-base font-extrabold">{L.techs}</h3>
      {isAdmin && (
        <form onSubmit={submit} className="mt-2 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900">
          <input className={`${inputClass} sm:w-48`} placeholder={L.name} aria-label={L.name} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input className={`${inputClass} sm:w-40`} placeholder={L.phone} aria-label={L.phone} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <select aria-label={L.specialty} className={`${inputClass} sm:w-40`} value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })}>
            {Object.entries(spec).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select aria-label={L.status} className={`${inputClass} sm:w-36`} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            {Object.entries(stat).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <FormActions className="w-full"><button className="min-h-10 rounded-lg bg-signal-500 px-4 text-xs font-bold text-white">{editing ? L.save : L.add}</button>
          {editing && <button type="button" className={btn} onClick={() => { setEditing(null); setForm(blank) }}>{L.cancel}</button>}</FormActions>
        </form>
      )}
      <div className="mt-2 grid gap-2">
        {list.length === 0 && <p className="text-sm text-slate-500">{L.empty}</p>}
        {list.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-800 bg-white dark:bg-slate-900">
            <b className="min-w-32">{t.name}</b>
            <span>{spec[t.specialty]}</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold dark:bg-slate-800">{stat[t.status]}</span>
            {t.phone && <span dir="ltr" className="text-xs text-slate-500">{t.phone}</span>}
            <span className="text-xs">{L.open}: <b><Num>{t.open_tasks}</Num></b></span>
            {t.overdue_tasks > 0 && <span className="text-xs font-bold text-red-700">{L.overdue}: <Num>{t.overdue_tasks}</Num></span>}
            {isAdmin && (
              <span className="ms-auto flex gap-2">
                <button className={btn} onClick={() => startEdit(t)}>{L.edit}</button>
                <button className="text-xs text-red-600 underline" onClick={async () => (await askConfirm(L.delete + '؟')) && run(() => api.delete(`/admin/technicians/${t.id}/`))}>{L.delete}</button>
              </span>
            )}
          </div>
        ))}
      </div>

      <h3 className="mt-6 text-base font-extrabold">{L.overdueTitle}</h3>
      <div className="mt-2 grid gap-2">
        {late.length === 0 && <p className="text-sm text-slate-500">{L.noOverdue}</p>}
        {late.map((t) => (
          <div key={t.id} className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm dark:border-red-900 dark:bg-red-950">
            <b>{t.title}</b> · {L.wo} {t.work_order_number} · {t.vehicle_label} · {t.responsible_name || '—'} · {L.due}: <span className="whitespace-nowrap">{formatDateTime(t.due_at, isAr)}</span>
          </div>
        ))}
      </div>

      <h3 className="mt-6 text-base font-extrabold">{L.productivity}</h3>
      {!isAdmin ? (
        <p className="mt-2 text-sm text-slate-500">{L.adminOnly}</p>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            <label className="font-bold">{L.from}
              <DateSelect className="mt-1 w-72 max-w-full" value={range.from} onChange={(v) => setRange({ ...range, from: v })} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear()} />
            </label>
            <label className="font-bold">{L.to}
              <DateSelect className="mt-1 w-72 max-w-full" value={range.to} onChange={(v) => setRange({ ...range, to: v })} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear()} />
            </label>
            {prod && <span className="text-slate-500">{formatDate(prod.from, isAr)} → {formatDate(prod.to, isAr)}</span>}
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs text-slate-500">
                  <th className="px-2 py-2 text-start">{L.name}</th><th className="px-2 py-2 text-start">{L.done}</th><th className="px-2 py-2 text-start">{L.avg}</th>
                  <th className="px-2 py-2 text-start">{L.onTime}</th><th className="px-2 py-2 text-start">{L.late}</th><th className="px-2 py-2 text-start">{L.pct}</th>
                  <th className="px-2 py-2 text-start">{L.open}</th><th className="px-2 py-2 text-start">{L.overdue}</th>
                </tr>
              </thead>
              <tbody>
                {(prod?.technicians || []).map((r) => (
                  <tr key={r.id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-2 py-2 font-bold">{r.name}</td><td className="px-2 py-2"><Num>{r.tasks_done}</Num></td>
                    <td className="px-2 py-2"><Num>{r.avg_minutes ?? '—'}</Num></td><td className="px-2 py-2"><Num>{r.on_time}</Num></td>
                    <td className="px-2 py-2"><Num>{r.late}</Num></td><td className="px-2 py-2">{r.on_time_pct != null ? <Num>{r.on_time_pct}%</Num> : '—'}</td>
                    <td className="px-2 py-2"><Num>{r.open_tasks}</Num></td><td className="px-2 py-2"><Num>{r.overdue_tasks}</Num></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
