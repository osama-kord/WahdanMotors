import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import axios from 'axios'
import { Ltr } from '../utils/bidi'
import { formatDate } from '../utils/dates'
import { VehicleTag } from '../components/Plate'

const COND = {
  ok: ['سليم', 'bg-emerald-100 text-emerald-800'],
  follow_up: ['يحتاج متابعة', 'bg-amber-100 text-amber-900'],
  repair: ['يحتاج إصلاح', 'bg-red-100 text-red-800'],
}
const SEV = { low: 'بسيطة', medium: 'متوسطة', high: 'عالية', critical: 'خطر' }

function Gallery({ photos }) {
  if (!photos?.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {photos.map((p, i) => (
        <a key={i} href={p.url} target="_blank" rel="noreferrer">
          <img src={p.thumb_url} alt={p.caption || ''} className="h-20 w-28 rounded-lg object-cover" />
          {p.caption && <span className="block max-w-28 truncate text-xs text-slate-500">{p.caption}</span>}
        </a>
      ))}
    </div>
  )
}

export default function PublicInspection() {
  const { token } = useParams()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    axios
      .get(`/api/inspections/${token}/`)
      .then((r) => setData(r.data))
      .catch(() => setError('مش قادرين نعرض تقرير الفحص ده'))
  }, [token])

  if (error)
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-extrabold text-slate-800 dark:text-white">{error}</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">اتأكد من اللينك اللي وصلك، أو كلّم المركز.</p>
        <Link to="/" className="mt-4 inline-block text-sm font-bold text-plate-700 underline">وهدان موتورز</Link>
      </div>
    )
  if (!data) return <p className="mx-auto max-w-2xl px-4 py-20 text-center text-slate-500">...</p>
  const c = data.counts
  return (
    <div dir="rtl" className="mx-auto max-w-2xl px-4 py-6">
      <Link to="/" className="no-print text-sm font-bold text-slate-500">وهدان موتورز</Link>
      <div className="print-doc mt-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">تقرير {data.stage_label}</h1>
        <p className="text-sm text-slate-500"><Ltr>{data.number}</Ltr> · {formatDate(data.date, true)}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <div><dt className="text-xs font-bold text-slate-500">العميل</dt><dd className="font-bold">{data.customer_name}</dd></div>
          <div className="col-span-2 min-w-0 sm:col-span-1"><dt className="text-xs font-bold text-slate-500">العربية</dt><dd className="mt-1 font-bold"><VehicleTag label={data.vehicle_label} plate={data.vehicle_plate} size="sm" /></dd></div>
          {data.mileage != null && <div><dt className="text-xs font-bold text-slate-500">العداد</dt><dd className="font-bold"><Ltr>{Number(data.mileage).toLocaleString('en-US')} km</Ltr></dd></div>}
          {data.fuel_label && <div><dt className="text-xs font-bold text-slate-500">البنزين</dt><dd className="font-bold">{data.fuel_label}</dd></div>}
          {data.warning_lights && <div className="col-span-2"><dt className="text-xs font-bold text-slate-500">لمبات التحذير</dt><dd>{data.warning_lights}</dd></div>}
          {data.exterior_notes && <div className="col-span-2"><dt className="text-xs font-bold text-slate-500">حالة الهيكل الخارجي</dt><dd className="whitespace-pre-line">{data.exterior_notes}</dd></div>}
          {data.belongings && <div className="col-span-2"><dt className="text-xs font-bold text-slate-500">متعلقات في العربية</dt><dd>{data.belongings}</dd></div>}
        </dl>
        <Gallery photos={data.photos} />
        {(c.ok + c.follow_up + c.repair > 0) && (
          <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold">
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">سليم {c.ok}</span>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">متابعة {c.follow_up}</span>
            <span className="rounded-full bg-red-100 px-3 py-1 text-red-800">إصلاح {c.repair}</span>
          </div>
        )}
        {data.summary && (
          <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm dark:bg-amber-950/30">
            <p className="text-xs font-bold text-slate-500">ملخص الفاحص{data.inspector ? ` (${data.inspector})` : ''}</p>
            <p className="mt-1 whitespace-pre-line">{data.summary}</p>
          </div>
        )}
        {data.groups.map((g) => (
          <div key={g.system} className="mt-5">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{g.label}</h2>
            <div className="mt-2 grid gap-2">
              {g.items.map((it, i) => (
                <div key={i} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex-1 text-sm font-semibold">{it.name}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${COND[it.condition]?.[1] || ''}`}>
                      {COND[it.condition]?.[0] || it.condition_label}{it.severity ? ` · ${SEV[it.severity]}` : ''}
                    </span>
                  </div>
                  {it.notes && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{it.notes}</p>}
                  <Gallery photos={it.photos} />
                </div>
              ))}
            </div>
          </div>
        ))}
        <p className="mt-6 text-xs text-slate-500">ده تقرير فحص من المركز. أي إصلاح هيتم بعد موافقتك على مقايسة بالأسعار.</p>
      </div>
    </div>
  )
}
