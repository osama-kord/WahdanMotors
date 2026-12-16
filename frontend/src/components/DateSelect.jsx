import { useEffect, useMemo, useRef, useState } from 'react'
import { monthNames, formatDate } from '../utils/dates'

const selectClass =
  'w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2.5 text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

// يوم / شهر (بالاسم) / سنة. القيمة بترجع yyyy-mm-dd أو '' لو لسه ناقص حاجة.
// lastEmitted بيحمي الاختيار الجزئي: لو الأب رجّع '' لأن التاريخ لسه ناقص،
// ما نمسحش اللي المستخدم اختاره. لكن لو الأب مسح القيمة بنفسه، بنرجع فاضي.
export default function DateSelect({ value, onChange, isAr, minYear, maxYear, labels, error, className = '' }) {
  const thisYear = new Date().getFullYear()
  const from = minYear ?? thisYear - 5
  const to = maxYear ?? thisYear + 5
  const months = useMemo(() => monthNames(isAr), [isAr])
  const [parts, setParts] = useState(() => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
    return m ? m.slice(1, 4) : ['', '', '']
  })
  const lastEmitted = useRef(null)

  useEffect(() => {
    if (value === lastEmitted.current) return
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
    setParts(m ? m.slice(1, 4) : ['', '', ''])
  }, [value])

  const emit = (ny, nm, nd) => {
    setParts([ny, nm, nd])
    let out = ''
    if (ny && nm && nd) {
      const max = new Date(Number(ny), Number(nm), 0).getDate()
      const day = Math.min(Number(nd), max)
      out = `${ny}-${nm}-${String(day).padStart(2, '0')}`
    }
    lastEmitted.current = out
    onChange(out)
  }

  const [py, pm, pd] = parts
  const years = []
  for (let i = from; i <= to; i++) years.push(i)
  return (
    <div className={className}>
      <div className="grid grid-cols-[1.1fr_1.5fr_1.2fr] gap-2">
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
