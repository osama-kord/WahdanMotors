// فاصل الصيانة لكل عربية: شهور وكيلومترات، الاتنين مطلوبين (الافتراضي 6 شهور و10,000 كم)
export const DEFAULT_INTERVAL = { service_interval_months: '6', service_interval_km: '10000' }

const T = {
  ar: {
    title: 'فاصل الصيانة',
    hint: 'كل عربية ليها فاصلها الخاص. موعد الصيانة القادم بيتحسب بالشهور من تاريخ إغلاق أمر الشغل، والعربية بتظهر مستحقة أول ما تعدّي المدة بالشهور أو الكيلومترات.',
    months: 'كل كام شهر (1 - 36)',
    km: 'كل كام كيلومتر (1000 - 100000)',
    monthsError: 'فاصل الصيانة بالشهور لازم يكون رقم صحيح بين 1 و 36',
    kmError: 'فاصل الصيانة بالكيلومترات لازم يكون رقم صحيح بين 1000 و 100000',
  },
  en: {
    title: 'Service interval',
    hint: 'Every car has its own interval. The next service date is counted in months from the work order close date, and the car shows as due as soon as either the months or the kilometres pass.',
    months: 'Every how many months (1 - 36)',
    km: 'Every how many km (1000 - 100000)',
    monthsError: 'Months interval must be a whole number from 1 to 36',
    kmError: 'Km interval must be a whole number from 1000 to 100000',
  },
}

const VEHICLE_TYPES = [
  ['', 'مش محدد', 'Not set'],
  ['passenger', 'ملاكي', 'Passenger car'],
  ['suv', 'دفع رباعي / SUV', 'SUV'],
  ['pickup', 'نقل / ربع نقل', 'Pickup / truck'],
  ['van', 'ميكروباص / فان', 'Van / minibus'],
  ['motorcycle', 'موتوسيكل', 'Motorcycle'],
]

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

// يرجّع { months, km } أرقام، أو { error } برسالة عربية/إنجليزي لو القيمة فاضية أو برا المدى
export function parseInterval(form, isAr) {
  const L = T[isAr ? 'ar' : 'en']
  const check = (raw, low, high) => {
    if (raw === '' || raw === null || raw === undefined) return null
    const n = Number(raw)
    return Number.isInteger(n) && n >= low && n <= high ? n : null
  }
  const months = check(form.service_interval_months, 1, 36)
  if (months === null) return { error: L.monthsError }
  const km = check(form.service_interval_km, 1000, 100000)
  if (km === null) return { error: L.kmError }
  return { months, km }
}

export default function IntervalFields({ form, setForm, isAr }) {
  const L = T[isAr ? 'ar' : 'en']
  return (
    <>
    <div className="sm:col-span-2">
      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">
        {isAr ? 'نوع العربية (بيحدد قايمة الفحص)' : 'Vehicle type (picks the inspection checklist)'}
      </label>
      <select className={inputClass} value={form.vehicle_type || ''} onChange={(e) => setForm({ ...form, vehicle_type: e.target.value })}>
        {VEHICLE_TYPES.map(([v, ar, en]) => (
          <option key={v} value={v}>{isAr ? ar : en}</option>
        ))}
      </select>
    </div>
    <div className="rounded-xl border border-slate-200 p-3 sm:col-span-2 dark:border-slate-700 bg-white dark:bg-slate-900">
      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">{L.title}</p>
      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{L.hint}</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{L.months}</label>
          <input
            className={inputClass}
            type="number"
            inputMode="numeric"
            min="1"
            max="36"
            required
            dir="ltr"
            value={form.service_interval_months}
            onChange={(e) => setForm({ ...form, service_interval_months: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{L.km}</label>
          <input
            className={inputClass}
            type="number"
            inputMode="numeric"
            min="1000"
            max="100000"
            step="500"
            required
            dir="ltr"
            value={form.service_interval_km}
            onChange={(e) => setForm({ ...form, service_interval_km: e.target.value })}
          />
        </div>
      </div>
    </div>
    </>
  )
}
