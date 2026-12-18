import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faArrowLeft, faArrowRight, faTag } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import { money } from '../utils/money'
import { formatDate } from '../utils/dates'

// كارت عرض واحد: بيتستخدم في الصفحة الرئيسية وفي صفحة العروض.
// single: لو العرض لوحده بياخد العرض كله والصورة جنب الكلام.
export function OfferCard({ offer: o, single = false }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const Arrow = isAr ? faArrowLeft : faArrowRight
  const title = isAr ? o.title_ar : o.title_en || o.title_ar
  const desc = isAr ? o.description_ar : o.description_en || o.description_ar
  const off = o.price != null && o.old_price != null && Number(o.old_price) > 0
    ? Math.round((1 - Number(o.price) / Number(o.old_price)) * 100)
    : 0
  // رقم العرض بيتبعت مع الحجز، فالورشة بتشوف العرض على الحجز نفسه
  const params = new URLSearchParams({ offer: String(o.id), ...(o.service_id ? { service: String(o.service_id) } : {}) })
  return (
    <li className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_16px_40px_-28px_rgba(14,15,18,0.45)] dark:border-slate-800 dark:bg-slate-900 ${single ? 'md:flex-row' : ''}`}>
      <div className={`relative ${single ? 'md:w-1/2 md:shrink-0' : ''}`}>
        {o.image ? (
          <img src={o.image} alt={title} loading="lazy" decoding="async" className={`aspect-[16/10] w-full object-cover ${single ? 'md:aspect-auto md:h-full md:min-h-72' : ''}`} />
        ) : (
          <div aria-hidden="true" className={`aspect-[16/10] w-full ${single ? 'md:aspect-auto md:h-full md:min-h-72' : ''} bg-[repeating-linear-gradient(135deg,var(--color-plate-700)_0_18px,var(--color-plate-800)_18px_36px)]`} />
        )}
        {off > 0 && (
          <span className="absolute start-3 top-3 rounded-md bg-signal-500 px-2.5 py-1 font-display text-sm font-extrabold text-white">
            {isAr ? `خصم ${off}%` : `${off}% off`}
          </span>
        )}
      </div>
      <div className={`flex flex-1 flex-col p-5 ${single ? 'md:p-8' : ''}`}>
        <h3 className={`font-extrabold leading-snug text-slate-950 dark:text-white ${single ? 'text-lg md:text-2xl' : 'text-lg'}`}>{title}</h3>
        {desc && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">{desc}</p>}
        {o.price != null && (
          <p className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-display text-2xl font-extrabold text-plate-700 dark:text-band">
              <bdi>{money(o.price)}</bdi> <span className="text-sm font-semibold">{isAr ? 'ج.م' : 'EGP'}</span>
            </span>
            {o.old_price != null && (
              <s className="text-sm text-slate-500 dark:text-slate-400">
                <span className="sr-only">{isAr ? 'بدل' : 'instead of'} </span><bdi>{money(o.old_price)}</bdi>
              </s>
            )}
          </p>
        )}
        {o.ends_on && (
          <p className="mt-2 text-xs font-semibold text-red-700 dark:text-red-400">
            {isAr ? 'العرض لحد' : 'Ends'} {formatDate(o.ends_on, isAr)}
          </p>
        )}
        <div className="mt-auto pt-5">
          <Link
            to={`/booking?${params}`}
            className="flex min-h-11 items-center justify-center gap-2 rounded-lg bg-signal-500 px-4 text-sm font-bold text-white hover:bg-signal-600"
          >
            {isAr ? 'احجز العرض' : 'Book this offer'}
            <FontAwesomeIcon icon={Arrow} className="text-xs" />
          </Link>
        </div>
      </div>
    </li>
  )
}

// العروض السارية النهارده (من السيرفر، اللي خلصت أو متخفية مبتجيش أصلًا)
export function useLiveOffers() {
  const [state, setState] = useState({ status: 'loading', offers: [] })
  useEffect(() => {
    let alive = true
    api.get('/offers/')
      .then((res) => { if (alive) setState({ status: 'ready', offers: res.data }) })
      .catch(() => { if (alive) setState({ status: 'error', offers: [] }) })
    return () => { alive = false }
  }, [])
  return state
}

const HOME_LIMIT = 3

// قسم العروض في الصفحة الرئيسية: أحدث 3 عروض ولينك لصفحة العروض.
// القسم كله مبيظهرش لو مفيش عروض.
export default function Offers() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const { offers } = useLiveOffers()

  if (offers.length === 0) return null
  const Arrow = isAr ? faArrowLeft : faArrowRight
  const shown = offers.slice(0, HOME_LIMIT)

  return (
    <section id="offers" aria-labelledby="offers-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 lg:pt-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-signal-500 text-white">
            <FontAwesomeIcon icon={faTag} />
          </span>
          <h2 id="offers-title" className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
            {isAr ? 'عروض المركز' : 'Our offers'}
          </h2>
        </div>
        <Link to="/offers" className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-plate-700 hover:underline dark:text-band">
          {offers.length > HOME_LIMIT
            ? (isAr ? `كل العروض (${offers.length})` : `All offers (${offers.length})`)
            : (isAr ? 'صفحة العروض' : 'Offers page')}
          <FontAwesomeIcon icon={Arrow} className="text-xs" />
        </Link>
      </div>
      <OffersGrid offers={shown} />
    </section>
  )
}

export function OffersGrid({ offers }) {
  const n = offers.length
  return (
    <ul className={`mt-8 grid gap-6 ${n > 1 ? 'md:grid-cols-2' : ''} ${n > 2 ? 'lg:grid-cols-3' : ''}`}>
      {offers.map((o) => <OfferCard key={o.id} offer={o} single={n === 1} />)}
    </ul>
  )
}
