import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    title: 'العربيات',
    subtitle: 'كل عربيات الورشة، مرتبة بالأقرب للصيانة.',
    add: 'إضافة عربية',
    search: 'بحث باللوحة أو الماركة أو اسم العميل',
    customer: 'العميل',
    make: 'الماركة',
    model: 'الموديل',
    year: 'سنة الصنع',
    plate: 'رقم اللوحة',
    vin: 'رقم الشاسيه',
    mileage: 'العداد (كم)',
    history: 'سجل الصيانة',
    close: 'إغلاق',
    save: 'حفظ',
    cancel: 'إلغاء',
    empty: 'مفيش سيارات',
    error: 'حصلت مشكلة، جرّب تاني',
    required: 'العميل والماركة والموديل مطلوبين',
    pickCustomer: 'اختار العميل',
    orders: 'أوامر الشغل',
    invoices: 'الفواتير',
    spent: 'إجمالي المصروف',
    noHistory: 'مفيش سجل صيانة للعربية دي لسه',
    noOrders: 'مفيش أوامر شغل',
    noInvoices: 'مفيش فواتير',
    cars: 'عربية',
    due: 'محتاجين صيانة',
    overdue: 'فات الميعاد',
    soon: 'قريبًا',
    kmDue: 'مستحقة بالكيلومترات',
    kmOver: 'عدّت الفاصل بـ',
    lastService: 'آخر صيانة',
    nextService: 'الصيانة القادمة',
    noDate: 'مفيش موعد',
    everyMonths: (n) => `كل ${n} شهر`,
    everyKm: (n) => `كل ${n} كم`,
    ownInterval: 'فاصل خاص بالعربية',
    defaultInterval: 'الفاصل الافتراضي للورشة',
    intervalWord: 'الفاصل',
    inWorkshop: 'في الورشة',
    loading: 'بنجيب العربيات...',
  },
  en: {
    title: 'Vehicles',
    subtitle: 'Every car in the workshop, nearest service first.',
    add: 'Add car',
    search: 'Search plate, make or customer name',
    customer: 'Customer',
    make: 'Make',
    model: 'Model',
    year: 'Year',
    plate: 'Plate',
    vin: 'VIN',
    mileage: 'Mileage (km)',
    history: 'Service history',
    close: 'Close',
    save: 'Save',
    cancel: 'Cancel',
    empty: 'No cars yet',
    error: 'Something went wrong, try again',
    required: 'Customer, make and model are required',
    pickCustomer: 'Pick the customer',
    orders: 'Work orders',
    invoices: 'Invoices',
    spent: 'Total spent',
    noHistory: 'No service history for this car yet',
    noOrders: 'No work orders',
    noInvoices: 'No invoices',
    cars: 'cars',
    due: 'due for service',
    overdue: 'Overdue',
    soon: 'Due soon',
    kmDue: 'Due by mileage',
    kmOver: 'past the interval by',
    lastService: 'Last service',
    nextService: 'Next service',
    noDate: 'No date',
    everyMonths: (n) => `every ${n} months`,
    everyKm: (n) => `every ${n} km`,
    ownInterval: "this car's own interval",
    defaultInterval: 'workshop default interval',
    intervalWord: 'Interval',
    inWorkshop: 'In workshop',
    loading: 'Loading cars...',
  },
}

const emptyForm = { customer: '', make: '', model: '', year: '', plate_number: '', vin: '' }

export default function VehiclesPanel() {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const [vehicles, setVehicles] = useState([])
  const [state, setState] = useState('loading')
  const [search, setSearch] = useState('')
  const [customers, setCustomers] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(emptyForm)
  const [formError, setFormError] = useState('')
  const [history, setHistory] = useState(null)
  const [historyFor, setHistoryFor] = useState(null)

  const load = useCallback(() => {
    setState('loading')
    api
      .get(`/admin/vehicles/${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`)
      .then((res) => {
        setVehicles(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [search])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
  }, [])

  const openHistory = (v) => {
    if (historyFor === v.id) {
      setHistoryFor(null)
      setHistory(null)
      return
    }
    setHistoryFor(v.id)
    setHistory(null)
    api.get(`/admin/vehicles/${v.id}/history/`).then((r) => setHistory(r.data)).catch(() => setHistory(null))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.customer || !form.make.trim() || !form.model.trim()) {
      setFormError(L.required)
      return
    }
    try {
      await api.post('/admin/vehicles/', {
        ...form,
        year: form.year || null,
      })
      setShowForm(false)
      setForm(emptyForm)
      load()
    } catch {
      setFormError(L.error)
    }
  }

  const todayIso = new Date().toLocaleDateString('en-CA')
  const soonIso = (() => {
    const d = new Date()
    d.setDate(d.getDate() + 30)
    return d.toLocaleDateString('en-CA')
  })()

  // استحقاق العربية: بالتاريخ و/أو بالكيلومترات من آخر صيانة (الباك إند بيبعت الاتنين)
  const dueInfo = (v) => {
    const iso = v.next_maintenance_date
    const due = v.service_due || {}
    const dateDue = due.date_due !== undefined ? Boolean(due.date_due) : Boolean(iso && iso < todayIso)
    const dateSoon = Array.isArray(due.reasons) ? due.reasons.includes('soon') : Boolean(iso && iso <= soonIso)
    return {
      dateDue,
      dateSoon,
      kmDue: Boolean(due.km_due),
      kmLeft: typeof due.km_left === 'number' ? due.km_left : null,
      months: due.interval_months || null,
      km: due.interval_km || null,
      monthsOwn: due.interval_months_source === 'vehicle',
      kmOwn: due.interval_km_source === 'vehicle',
    }
  }
  const isDue = (v) => {
    const d = dueInfo(v)
    return d.dateDue || d.kmDue
  }
  const needsAttention = (v) => {
    const d = dueInfo(v)
    return d.dateDue || d.kmDue || d.dateSoon
  }

  // الأقرب صيانة الأول، والعربيات اللي ملهاش موعد في الآخر
  const sorted = [...vehicles].sort((a, b) => {
    const ad = a.next_maintenance_date || ''
    const bd = b.next_maintenance_date || ''
    const nameA = `${a.make} ${a.model}`
    const nameB = `${b.make} ${b.model}`
    if (!ad && !bd) {
      const ak = isDue(a) ? 0 : 1
      const bk = isDue(b) ? 0 : 1
      if (ak !== bk) return ak - bk
      return nameA.localeCompare(nameB)
    }
    if (!ad) return 1
    if (!bd) return -1
    if (ad === bd) return nameA.localeCompare(nameB)
    return ad < bd ? -1 : 1
  })
  const dueCount = sorted.filter(needsAttention).length

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-black">{L.title}</h2>
          <p className="text-sm text-slate-500">{L.subtitle}</p>
        </div>
        <button onClick={() => setShowForm((v) => !v)} className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-amber-600">
          {L.add}
        </button>
      </div>

      {showForm && (
        <form onSubmit={submit} className="mt-4 grid gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-800 sm:grid-cols-3">
          <select className={inputClass} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })}>
            <option value="">{L.pickCustomer}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} — {c.phone}</option>
            ))}
          </select>
          <input className={inputClass} placeholder={L.make} value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })} />
          <input className={inputClass} placeholder={L.model} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
          <input className={inputClass} type="number" placeholder={L.year} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
          <input className={inputClass} placeholder={L.plate} value={form.plate_number} onChange={(e) => setForm({ ...form, plate_number: e.target.value })} />
          <input className={inputClass} placeholder={L.vin} value={form.vin} onChange={(e) => setForm({ ...form, vin: e.target.value })} />
          {formError && <p className="text-sm text-red-500 sm:col-span-3">{formError}</p>}
          <div className="flex gap-2 sm:col-span-3">
            <button type="submit" className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-bold text-white">{L.save}</button>
            <button type="button" onClick={() => setShowForm(false)} className="rounded-xl border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700">{L.cancel}</button>
          </div>
        </form>
      )}

      <input className={`${inputClass} mt-4 sm:w-80`} placeholder={L.search} value={search} onChange={(e) => setSearch(e.target.value)} />

      {state === 'ready' && (
        <p className="mt-3 text-sm font-bold text-slate-600 dark:text-slate-300">
          {sorted.length} {L.cars} · {dueCount} {L.due}
        </p>
      )}

      {state === 'loading' && (
        <div className="mt-4 space-y-2">
          <p className="text-sm text-slate-500">{L.loading}</p>
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {state === 'error' && <p className="mt-4 text-sm text-red-500">{L.error}</p>}
      {state === 'ready' && vehicles.length === 0 && <p className="mt-4 text-sm text-slate-500">{L.empty}</p>}

      <div className="mt-4 grid gap-2">
        {sorted.map((v) => {
          const due = dueInfo(v)
          return (
          <div key={v.id} className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-black">{v.make} {v.model}</span>
                {v.year && <span className="ms-1 text-sm text-slate-500">({v.year})</span>}
                <span className="mx-2 text-slate-400">|</span>
                <span className="font-mono text-sm">{v.plate_number || '—'}</span>
                <span className="mx-2 text-slate-400">|</span>
                <span className="text-sm text-slate-600 dark:text-slate-300">{v.customer_name}</span>
                {v.mileage && <span className="ms-2 text-xs text-slate-500">{Number(v.mileage).toLocaleString()} km</span>}
              </div>
              <button onClick={() => openHistory(v)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700">
                {historyFor === v.id ? L.close : L.history}
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500">
                {L.nextService}: <span dir="ltr" className="font-semibold text-slate-700 dark:text-slate-200">{v.next_maintenance_date || L.noDate}</span>
              </span>
              {v.last_service_mileage != null && (
                <span className="text-slate-400">
                  {L.lastService}: <span dir="ltr">{Number(v.last_service_mileage).toLocaleString()}</span> كم
                </span>
              )}
              {(due.months || due.km) && (
                <span className="text-slate-500" data-testid="interval-line">
                  {L.intervalWord}:{' '}
                  {due.months && (
                    <span className={due.monthsOwn ? 'font-bold text-amber-700 dark:text-amber-400' : ''}>
                      {L.everyMonths(due.months)} ({due.monthsOwn ? L.ownInterval : L.defaultInterval})
                    </span>
                  )}
                  {due.months && due.km && ' · '}
                  {due.km && (
                    <span className={due.kmOwn ? 'font-bold text-amber-700 dark:text-amber-400' : ''}>
                      {L.everyKm(due.km.toLocaleString())} ({due.kmOwn ? L.ownInterval : L.defaultInterval})
                    </span>
                  )}
                </span>
              )}
              {due.dateDue && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                  {L.overdue}
                  {due.months && (
                    <span className="ms-1 font-normal">({L.everyMonths(due.months)} · {due.monthsOwn ? L.ownInterval : L.defaultInterval})</span>
                  )}
                </span>
              )}
              {due.kmDue && (
                <span className="rounded-full bg-red-100 px-2 py-0.5 font-bold text-red-700 dark:bg-red-950 dark:text-red-300">
                  {L.kmDue}
                  {due.kmLeft !== null && (
                    <span className="ms-1 font-normal">
                      ({L.kmOver} <span dir="ltr">{Math.abs(due.kmLeft).toLocaleString()}</span> كم)
                    </span>
                  )}
                  {due.km && (
                    <span className="ms-1 font-normal">
                      · {L.everyKm(due.km.toLocaleString())} · {due.kmOwn ? L.ownInterval : L.defaultInterval}
                    </span>
                  )}
                </span>
              )}
              {due.dateSoon && !due.dateDue && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-700 dark:bg-amber-950 dark:text-amber-300">{L.soon}</span>
              )}
              {v.open_work_order && (
                <span className="rounded-full bg-slate-900 px-2 py-0.5 font-bold text-white dark:bg-white dark:text-slate-900">
                  {L.inWorkshop} · <span dir="ltr">{v.open_work_order.number}</span>
                </span>
              )}
            </div>

            {historyFor === v.id && (
              <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                {!history && <p className="text-sm text-slate-500">...</p>}
                {history && (
                  <>
                    <p className="text-sm font-bold">{L.spent}: {Number(history.total_spent).toLocaleString()} EGP</p>
                    <h5 className="mt-3 text-xs font-black text-slate-500">{L.orders}</h5>
                    {history.work_orders.length === 0 && <p className="text-sm text-slate-500">{L.noOrders}</p>}
                    {history.work_orders.map((o) => (
                      <div key={o.id} className="mt-1 flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5 text-sm dark:border-slate-800">
                        <span><b>{o.number}</b> — {o.complaint || '—'}</span>
                        <span className="text-xs text-slate-500">{o.status_label} · {Number(o.total).toLocaleString()} EGP · {o.opened_at?.slice(0, 10)}</span>
                      </div>
                    ))}
                    <h5 className="mt-3 text-xs font-black text-slate-500">{L.invoices}</h5>
                    {history.invoices.length === 0 && <p className="text-sm text-slate-500">{L.noInvoices}</p>}
                    {history.invoices.map((i) => (
                      <div key={i.id} className="mt-1 flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5 text-sm dark:border-slate-800">
                        <span><b>{i.number}</b> — {i.issued_at}</span>
                        <span className="text-xs text-slate-500">{i.status_label} · {Number(i.total).toLocaleString()} EGP</span>
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>
          )
        })}
      </div>
    </div>
  )
}
