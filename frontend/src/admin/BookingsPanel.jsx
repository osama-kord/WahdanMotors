import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import { formatDate, formatClock } from '../utils/dates'
import { Bidi, Ltr } from '../utils/bidi'
import { VehicleTag } from '../components/Plate'
import PhotoGrid from '../components/PhotoGrid'

const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled']
const CONVERTED_AR = 'اتحوّل لأمر شغل'

const badgeClass = {
  pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300',
  confirmed: 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300',
  completed: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300',
  converted: 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300',
}

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const SOURCE_AR = {
  direct: 'مباشر',
  facebook: 'فيسبوك',
  instagram: 'إنستجرام',
  whatsapp: 'واتساب',
  google: 'جوجل',
}

// الحجز جه من «احجز العرض»: اسم العرض وسعره وقت الحجز
function OfferBadge({ b, isAr }) {
  if (!b.offer_title) return null
  return (
    <span className="mt-1 inline-flex max-w-full flex-wrap items-center gap-1 rounded-full bg-signal-500/10 px-2 py-0.5 text-[11px] font-bold text-signal-700 dark:text-signal-400">
      🏷️ {isAr ? 'عرض:' : 'Offer:'} <Bidi text={b.offer_title} />
      {b.offer_price != null && <> · <Ltr>{Number(b.offer_price).toLocaleString('en-US')}</Ltr> {isAr ? 'جنيه' : 'EGP'}</>}
    </span>
  )
}

function sourceLabel(value, isAr) {
  const key = (value || 'direct').trim().toLowerCase() || 'direct'
  if (isAr) return SOURCE_AR[key] || key
  return key === 'direct' ? 'Direct' : key
}

export default function BookingsPanel({ onOpenWorkOrder, initialFilter = 'all', isAdmin = false }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [bookings, setBookings] = useState([])
  const [filter, setFilter] = useState(initialFilter)
  const [listState, setListState] = useState('loading')
  const [sources, setSources] = useState([])
  const [converting, setConverting] = useState(null)

  const [total, setTotal] = useState(0)
  const [loadingMore, setLoadingMore] = useState(false)
  const pages = useRef(1)
  const statusQuery = filter === 'all' ? '' : `status=${filter}&`

  const fetchPages = useCallback(async (upTo) => {
    let all = []
    let count = 0
    for (let p = 1; p <= upTo; p += 1) {
      const res = await api.get(`/admin/bookings/?${statusQuery}page=${p}`)
      const data = res.data
      if (Array.isArray(data)) return { all: data, count: data.length, pages: 1 }
      all = all.concat(data.results)
      count = data.count
      if (!data.next) return { all, count, pages: p }
    }
    return { all, count, pages: upTo }
  }, [statusQuery])

  // الفلتر بيرجّع لأول صفحة، وأي تحديث بعد تغيير حالة بيحافظ على اللي اتفتح من صفحات
  const load = useCallback((opts = {}) => {
    if (!opts.silent) {
      setListState('loading')
      pages.current = 1
    }
    fetchPages(pages.current)
      .then(({ all, count, pages: got }) => {
        pages.current = got
        setBookings(all)
        setTotal(count)
        setListState('ready')
        // رقم الحجوزات الجديدة في القائمة الجانبية يتحدّث بعد أي تغيير هنا
        window.dispatchEvent(new Event('overview-refresh'))
      })
      .catch(() => setListState('error'))
  }, [fetchPages])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const res = await api.get(`/admin/bookings/?${statusQuery}page=${pages.current + 1}`)
      pages.current += 1
      setBookings((list) => {
        const seen = new Set(list.map((b) => b.id))
        return list.concat(res.data.results.filter((b) => !seen.has(b.id)))
      })
      setTotal(res.data.count)
    } catch {
      showToast(isAr ? 'مش قادرين نحمّل باقي الحجوزات' : 'Could not load more bookings', 'error')
    } finally {
      setLoadingMore(false)
    }
  }

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    api
      .get('/admin/bookings/sources/')
      .then((res) => setSources(res.data.sources || []))
      .catch(() => setSources([]))
  }, [bookings])

  const changeStatus = async (id, status) => {
    const previous = bookings.find((b) => b.id === id)?.status
    // الحالة بتتغير في الكارت على طول، والطلب بيمشي في الخلفية
    setBookings((list) => list.map((b) => (b.id === id ? { ...b, status } : b)))
    try {
      await api.patch(`/admin/bookings/${id}/`, { status })
      showToast(isAr ? 'تم تحديث حالة الحجز' : 'Booking status updated')
      load({ silent: true })
    } catch {
      setBookings((list) => list.map((b) => (b.id === id ? { ...b, status: previous } : b)))
      showToast(isAr ? 'مش قادرين نحدّث حالة الحجز' : 'Could not update the booking status', 'error')
    }
  }

  const statusLabel = (st) => (st === 'converted' ? (isAr ? CONVERTED_AR : 'Converted to work order') : t(`admin.${st}`))

  // حذف نهائي (للأدمن): للحجوزات الوهمية أو المكررة. اللي اتحوّل لأمر شغل مالوش حذف.
  const remove = async (b) => {
    const ok = await askConfirm(
      isAr
        ? `حذف حجز ${b.customer_name} نهائيًا؟ هيتمسح هو وصوره، وهيتسجل في سجل المراجعة. لو الحجز حقيقي والعميل لغاه، الأفضل تخليه «ملغي».`
        : `Delete ${b.customer_name}'s booking for good? It and its photos are removed and it is written to the audit log. If it was real and the customer cancelled, set it to Cancelled instead.`,
      { tone: 'danger', confirmLabel: isAr ? 'احذف' : 'Delete' },
    )
    if (!ok) return
    try {
      await api.delete(`/admin/bookings/${b.id}/`)
      setBookings((list) => list.filter((x) => x.id !== b.id))
      setTotal((n) => Math.max(0, n - 1))
      showToast(isAr ? 'الحجز اتحذف' : 'Booking deleted')
      window.dispatchEvent(new Event('overview-refresh')) // عداد الحجوزات الجديدة
      load({ silent: true })
    } catch (err) {
      showToast(err?.response?.data?.detail || (isAr ? 'مش قادرين نحذف الحجز' : 'Could not delete the booking'), 'error')
    }
  }

  const convert = async (b) => {
    setConverting(b.id)
    try {
      const res = await api.post(`/admin/bookings/${b.id}/convert/`)
      showToast(isAr ? `تم إنشاء أمر الشغل ${res.data.number}` : `Work order ${res.data.number} created`)
      load({ silent: true })
      onOpenWorkOrder?.(res.data.id)
    } catch (err) {
      const msg = err?.response?.data?.detail
      showToast(msg || (isAr ? 'مش قادرين نحوّل الحجز' : 'Could not convert the booking'), 'error')
      load({ silent: true })
    } finally {
      setConverting(null)
    }
  }

  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-2">
        {['all', ...STATUSES, 'converted'].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`min-h-11 rounded-full px-4 py-2 text-sm font-semibold transition ${
              filter === s
                ? 'bg-plate-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            {t(`admin.${s}`)}
          </button>
        ))}
      </div>

      {sources.length > 0 && (
        <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className={labelClass}>{isAr ? 'الحجوزات حسب المصدر' : 'Bookings by source'}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {sources.map((s) => (
              <span
                key={s.source}
                className="rounded-full bg-white px-3 py-1 text-xs font-bold text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200"
              >
                {sourceLabel(s.source, isAr)} · {s.count}
              </span>
            ))}
          </div>
        </div>
      )}

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>}
      {listState === 'ready' && bookings.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.empty')}</p>
      )}

      {listState === 'ready' && bookings.length > 0 && (
        <>
        <p className="mt-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
          {isAr ? 'عرض ' : 'Showing '}<bdi dir="ltr">{bookings.length}</bdi>{isAr ? ' من ' : ' of '}<bdi dir="ltr">{total}</bdi>{isAr ? ' حجز' : ' bookings'}
        </p>
        <div className="mt-6 hidden overflow-hidden rounded-xl border border-slate-200 lg:block dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 text-start">{t('admin.customer', { defaultValue: isAr ? 'العميل' : 'Customer' })}</th>
                <th className="px-3 py-2.5 text-start">{t('admin.car')}</th>
                <th className="px-3 py-2.5 text-start">{t('admin.service')}</th>
                <th className="px-3 py-2.5 text-start">{t('admin.appointment')}</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                <th className="px-3 py-2.5 text-start">{t('admin.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {bookings.map((b) => (
                <tr key={b.id} className="border-t border-slate-100 align-middle dark:border-slate-800">
                  <td className="px-3 py-3">
                    <div className="font-extrabold">{b.customer_name}</div>
                    <div dir="ltr" className="whitespace-nowrap text-start font-mono text-xs text-slate-500 dark:text-slate-400">{b.phone}</div>
                  </td>
                  <td className="px-3 py-3"><VehicleTag label={b.vehicle_label} plate={b.plate_number} /></td>
                  <td className="px-3 py-3">
                    {isAr ? b.service_name_ar : b.service_name_en}
                    {b.offer_title && <div><OfferBadge b={b} isAr={isAr} /></div>}
                    {b.notes && <p className="mt-1 max-w-xs text-xs text-slate-600 dark:text-slate-300">{b.notes}</p>}
                    {b.photos?.length > 0 && (
                      <div className="mt-2 w-40"><PhotoGrid photos={b.photos} ar={isAr} className="grid-cols-3" /></div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <span className="whitespace-nowrap">{formatDate(b.preferred_date, isAr)}</span>{' '}
                    <Ltr className="whitespace-nowrap text-slate-500 dark:text-slate-400">{formatClock(b.preferred_time, isAr)}</Ltr>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`inline-block whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${badgeClass[b.status]}`}>{statusLabel(b.status)}</span>
                    <div className="mt-1 whitespace-nowrap text-xs font-bold text-slate-600 dark:text-slate-300">
                      {sourceLabel(b.source, isAr)}{b.utm_campaign ? <> · <Ltr>{b.utm_campaign}</Ltr></> : ''}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    {b.status === 'converted' ? (
                      <button
                        onClick={() => b.work_order_id && onOpenWorkOrder?.(b.work_order_id)}
                        className="min-h-9 whitespace-nowrap rounded-lg border border-purple-300 px-3 py-1.5 text-xs font-bold text-purple-700 dark:border-purple-800 dark:text-purple-300"
                      >
                        {isAr ? `افتح ${b.work_order_number || 'أمر الشغل'}` : `Open ${b.work_order_number || 'work order'}`}
                      </button>
                    ) : (
                      <div className="flex flex-nowrap items-center gap-2">
                        <select
                          className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                          value={b.status}
                          onChange={(e) => changeStatus(b.id, e.target.value)}
                        >
                          {STATUSES.map((st) => (
                            <option key={st} value={st}>{t(`admin.${st}`)}</option>
                          ))}
                        </select>
                        {b.status !== 'cancelled' && b.status !== 'completed' && (
                          <button
                            disabled={converting === b.id}
                            onClick={() => convert(b)}
                            className="min-h-9 whitespace-nowrap rounded-lg bg-signal-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-signal-600 disabled:opacity-60"
                          >
                            {isAr ? 'حوّل لأمر شغل' : 'Convert to work order'}
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            onClick={() => remove(b)}
                            className="min-h-9 whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            {isAr ? 'حذف' : 'Delete'}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 grid gap-3 lg:hidden">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-base font-extrabold leading-tight">{b.customer_name}</div>
                  <div dir="ltr" className="mt-1 whitespace-nowrap font-mono text-sm text-slate-500 dark:text-slate-400">
                    {b.phone}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold ${badgeClass[b.status]}`}
                  >
                    {statusLabel(b.status)}
                  </span>
                  <span className="whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {sourceLabel(b.source, isAr)}
                    {b.utm_campaign ? ` · ${b.utm_campaign}` : ''}
                  </span>
                </div>
              </div>

              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                <div className="col-span-2">
                  <dt className={labelClass}>{t('admin.car')}</dt>
                  <dd className="mt-0.5"><VehicleTag label={b.vehicle_label} plate={b.plate_number} /></dd>
                </div>
                <div className="col-span-2">
                  <dt className={labelClass}>{t('admin.service')}</dt>
                  <dd className="mt-0.5">{isAr ? b.service_name_ar : b.service_name_en}{b.offer_title && <div><OfferBadge b={b} isAr={isAr} /></div>}</dd>
                </div>
                {b.notes && (
                  <div className="col-span-2">
                    <dt className={labelClass}>{isAr ? 'ملاحظات العميل' : 'Customer notes'}</dt>
                    <dd className="mt-0.5 whitespace-pre-line">{b.notes}</dd>
                  </div>
                )}
                {b.photos?.length > 0 && (
                  <div className="col-span-2">
                    <dt className={labelClass}>{isAr ? `صور من العميل (${b.photos.length})` : `Customer photos (${b.photos.length})`}</dt>
                    <dd className="mt-1"><PhotoGrid photos={b.photos} ar={isAr} className="grid-cols-3" /></dd>
                  </div>
                )}
                <div>
                  <dt className={labelClass}>{t('admin.appointment')}</dt>
                  <dd className="mt-0.5 whitespace-nowrap">
                    {formatDate(b.preferred_date, isAr)}
                    {' '}<Ltr className="text-slate-500 dark:text-slate-400">{formatClock(b.preferred_time, isAr)}</Ltr>
                  </dd>
                </div>
                <div>
                  <dt className={labelClass}>{t('admin.actions')}</dt>
                  <dd className="mt-1">
                    {b.status === 'converted' ? (
                      <button
                        onClick={() => b.work_order_id && onOpenWorkOrder?.(b.work_order_id)}
                        className="w-full rounded-lg border border-purple-300 px-2 py-2 text-sm font-bold text-purple-700 dark:border-purple-800 dark:text-purple-300"
                      >
                        {isAr ? `افتح ${b.work_order_number || 'أمر الشغل'}` : `Open ${b.work_order_number || 'work order'}`}
                      </button>
                    ) : (
                      <div className="grid gap-2">
                        <select
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                          value={b.status}
                          onChange={(e) => changeStatus(b.id, e.target.value)}
                        >
                          {STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {t(`admin.${s}`)}
                            </option>
                          ))}
                        </select>
                        {b.status !== 'cancelled' && b.status !== 'completed' && (
                          <button
                            disabled={converting === b.id}
                            onClick={() => convert(b)}
                            className="w-full rounded-lg bg-signal-500 px-2 py-2 text-sm font-bold text-white hover:bg-signal-600 disabled:opacity-60"
                          >
                            {isAr ? 'حوّل لأمر شغل' : 'Convert to work order'}
                          </button>
                        )}
                        {isAdmin && (
                          <button
                            onClick={() => remove(b)}
                            className="w-full rounded-lg border border-red-200 px-2 py-2 text-sm font-bold text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
                          >
                            {isAr ? 'حذف الحجز' : 'Delete booking'}
                          </button>
                        )}
                      </div>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
        {bookings.length < total && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className="min-h-11 rounded-full bg-slate-100 px-6 py-2 text-sm font-bold text-slate-800 hover:bg-slate-200 disabled:opacity-60 dark:bg-slate-800 dark:text-slate-100"
            >
              {loadingMore ? (isAr ? 'بنحمّل...' : 'Loading...') : isAr ? <>حمّل الباقي (<bdi dir="ltr">{total - bookings.length}</bdi>)</> : `Load the other ${total - bookings.length}`}
            </button>
          </div>
        )}
        </>
      )}
    </div>
  )
}
