import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled']

const badgeClass = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  confirmed: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
  completed: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
}

export default function BookingsPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [bookings, setBookings] = useState([])
  const [filter, setFilter] = useState('all')
  const [listState, setListState] = useState('loading')

  const load = useCallback(() => {
    setListState('loading')
    const query = filter === 'all' ? '' : `?status=${filter}`
    api
      .get(`/admin/bookings/${query}`)
      .then((res) => {
        setBookings(res.data.results ?? res.data)
        setListState('ready')
      })
      .catch(() => setListState('error'))
  }, [filter])

  useEffect(() => {
    load()
  }, [load])

  const changeStatus = async (id, status) => {
    await api.patch(`/admin/bookings/${id}/`, { status })
    load()
  }

  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-2">
        {['all', ...STATUSES].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
              filter === s
                ? 'bg-amber-500 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {t(`admin.${s}`)}
          </button>
        ))}
      </div>

      {listState === 'loading' && <p className="mt-8 text-slate-500">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-500">{t('admin.error')}</p>}
      {listState === 'ready' && bookings.length === 0 && (
        <p className="mt-8 text-slate-500">{t('admin.empty')}</p>
      )}

      {listState === 'ready' && bookings.length > 0 && (
        <div className="mt-6 overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900">
              <tr>
                {['customer', 'car', 'service', 'appointment', 'status', 'actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-start font-bold">
                    {t(`admin.${h}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {bookings.map((b) => (
                <tr key={b.id} className="bg-white dark:bg-slate-950">
                  <td className="px-4 py-3">
                    <div className="font-semibold">{b.customer_name}</div>
                    <div dir="ltr" className="text-slate-500">{b.phone}</div>
                  </td>
                  <td className="px-4 py-3">
                    {b.car_type} {b.car_model}
                    {b.plate_number && <div className="text-slate-500">{b.plate_number}</div>}
                  </td>
                  <td className="px-4 py-3">{isAr ? b.service_name_ar : b.service_name_en}</td>
                  <td className="px-4 py-3">
                    <div dir="ltr">{b.preferred_date}</div>
                    <div dir="ltr" className="text-slate-500">{b.preferred_time?.slice(0, 5)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${badgeClass[b.status]}`}>
                      {t(`admin.${b.status}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                      value={b.status}
                      onChange={(e) => changeStatus(b.id, e.target.value)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {t(`admin.${s}`)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}