import { useMemo, useState, useEffect } from 'react'
import { monthNames, formatDate } from '../utils/dates'

const selectClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-amber-900'

// يوم / شهر (بالاسم) / سنة. القيمة بترجع yyyy-mm-dd أو '' لو لسه ناقص حاجة.
function useStateParts(y, m, d) {
  const [parts, setParts] = useState([y, m, d])
  useEffect(() => {
    if (y && m && d) setParts([y, m, d])
  }, [y, m, d])
  return [parts, setParts]
}

export default function DateSelect({ value, onChange, isAr, minYear, maxYear, labels, error }) {
  const [y, m, d] = /^(\d{4})-(\d{2})-(\d{2})$/.test(value || '') ? value.split('-') : ['', '', '']
  const months = useMemo(() => monthNames(isAr), [isAr])
  const [parts, setParts] = useStateParts(y, m, d)
  const emit = (ny, nm, nd) => {
    setParts([ny, nm, nd])
    if (ny && nm && nd) {
      const max = new Date(Number(ny), Number(nm), 0).getDate()
      const day = Math.min(Number(nd), max)
      onChange(`${ny}-${nm}-${String(day).padStart(2, '0')}`)
    } else onChange('')
  }
  const [py, pm, pd] = parts
  const years = []
  for (let i = minYear; i <= maxYear; i++) years.push(i)
  return (
    <div>
      <div className="grid grid-cols-[1fr_1.6fr_1.2fr] gap-2">
        <select aria-label={labels.day} className={selectClass} value={pd} onChange={(e) => emit(py, pm, e.target.value)}>
          <option value="">{labels.day}</option>
          {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')).map((x) => (
            <option key={x} value={x}>{Number(x)}</option>
          ))}
        </select>
        <select aria-label={labels.month} className={selectClass} value={pm} onChange={(e) => emit(py, e.target.value, pd)}>
          <option value="">{labels.month}</option>
          {months.map((name, i) => (
            <option key={name} value={String(i + 1).padStart(2, '0')}>{name}</option>
          ))}
        </select>
        <select aria-label={labels.year} className={selectClass} value={py} onChange={(e) => emit(e.target.value, pm, pd)}>
          <option value="">{labels.year}</option>
          {years.map((x) => <option key={x} value={String(x)}>{x}</option>)}
        </select>
      </div>
      {value && <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-200">{formatDate(value, isAr, true)}</p>}
      {error}
    </div>
  )
}
