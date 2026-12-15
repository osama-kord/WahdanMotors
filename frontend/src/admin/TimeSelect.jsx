const selectClass =
  'rounded-xl border border-slate-300 bg-white px-2 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

// وقت بصيغة 12 ساعة بالعربي (9:00 ص) بدل مدخل الوقت بتاع المتصفح اللي بيكتب AM/PM.
// القيمة بتتخزن دايمًا HH:MM بنظام 24 ساعة.
export default function TimeSelect({ value, onChange, isAr = true, label = '' }) {
  const [hRaw, mRaw] = String(value || '09:00').split(':')
  const h24 = Number(hRaw) || 0
  const minute = Number(mRaw) || 0
  const pm = h24 >= 12
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5)
  if (!minutes.includes(minute)) minutes.push(minute)
  minutes.sort((a, b) => a - b)

  const emit = (h12, m, isPm) => {
    const h = (h12 % 12) + (isPm ? 12 : 0)
    onChange(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`)
  }

  return (
    <div className="flex items-center gap-1.5" dir="ltr" role="group" aria-label={label}>
      <select className={selectClass} value={hour12} aria-label={`${label} ${isAr ? 'الساعة' : 'hour'}`}
        onChange={(e) => emit(Number(e.target.value), minute, pm)}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={n}>{n}</option>
        ))}
      </select>
      <span className="font-bold text-slate-500 dark:text-slate-400">:</span>
      <select className={selectClass} value={minute} aria-label={`${label} ${isAr ? 'الدقيقة' : 'minute'}`}
        onChange={(e) => emit(hour12, Number(e.target.value), pm)}>
        {minutes.map((n) => (
          <option key={n} value={n}>{String(n).padStart(2, '0')}</option>
        ))}
      </select>
      <select className={selectClass} value={pm ? 'pm' : 'am'} aria-label={`${label} ${isAr ? 'ص أو م' : 'AM or PM'}`}
        onChange={(e) => emit(hour12, minute, e.target.value === 'pm')}>
        <option value="am">{isAr ? 'ص' : 'AM'}</option>
        <option value="pm">{isAr ? 'م' : 'PM'}</option>
      </select>
    </div>
  )
}
