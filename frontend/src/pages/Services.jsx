import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { money } from '../utils/money'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faClock, faArrowLeft, faArrowRight } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'

export default function Services() {
  const { t, i18n } = useTranslation()
  const [services, setServices] = useState([])
  const [state, setState] = useState('loading')
  const isAr = i18n.language === 'ar'

  useEffect(() => {
    api
      .get('/services/')
      .then((res) => {
        setServices(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <h1 className="text-3xl font-extrabold text-slate-950 sm:text-4xl dark:text-white">{t('services.title')}</h1>
      <p className="mt-2 max-w-xl text-slate-600 dark:text-slate-300">{t('services.subtitle')}</p>

      {state === 'loading' && (
        <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-slate-200 md:grid-cols-2 dark:border-slate-800">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 animate-pulse bg-slate-100 dark:bg-slate-800/60" />
          ))}
        </div>
      )}
      {state === 'error' && <p role="alert" className="mt-8 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">{t('services.error')}</p>}

      {services.length > 0 && (
        <ul className="mt-8 grid overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
          {services.map((s) => (
            <li key={s.id} className="flex flex-col gap-3 border-b border-slate-200 p-6 dark:border-slate-800 md:[&:nth-child(odd)]:border-e">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {isAr ? s.name_ar : s.name_en || s.name_ar}
                </h2>
                {s.price && (
                  <span className="shrink-0 font-display text-xl font-bold text-plate-700 dark:text-band">
                    {money(s.price)} <span className="text-sm font-semibold">{isAr ? 'ج.م' : 'EGP'}</span>
                  </span>
                )}
              </div>
              <p className="flex-1 leading-relaxed text-slate-600 dark:text-slate-300">
                {isAr ? s.description_ar : s.description_en || s.description_ar}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <FontAwesomeIcon icon={faClock} />
                  {t('services.duration')}: {s.duration_minutes} {t('services.minutes')}
                </p>
                <Link
                  to={`/booking?service=${s.id}`}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-plate-700 px-4 text-sm font-bold text-plate-700 transition-colors hover:bg-plate-700 hover:text-white dark:border-band dark:text-band dark:hover:bg-band dark:hover:text-slate-950"
                >
                  {t('services.book')}
                  <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} className="text-xs" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
