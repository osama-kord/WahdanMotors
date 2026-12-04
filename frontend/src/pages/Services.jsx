import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { money } from '../utils/money'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faScrewdriverWrench, faClock, faArrowLeft, faArrowRight } from '@fortawesome/free-solid-svg-icons'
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
    <section className="mx-auto max-w-6xl px-4 py-14">
      <div className="animate-fade-up mb-10 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
          <FontAwesomeIcon icon={faScrewdriverWrench} />
          {t('brand')}
        </span>
        <h1 className="mt-3 text-3xl font-black md:text-4xl">{t('services.title')}</h1>
        <p className="mx-auto mt-2 max-w-xl text-slate-600 dark:text-slate-300">{t('services.subtitle')}</p>
      </div>

      {state === 'loading' && (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-56 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800/60" />
          ))}
        </div>
      )}
      {state === 'error' && <p className="mt-10 text-center text-red-700 dark:text-red-400">{t('services.error')}</p>}

      <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {services.map((s, idx) => (
          <div
            key={s.id}
            style={{ animationDelay: `${idx * 60}ms` }}
            className="animate-fade-up group flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:border-amber-300 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-700"
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-orange-700 transition-transform duration-300 group-hover:scale-110 dark:bg-amber-900/50 dark:text-amber-300">
                <FontAwesomeIcon icon={faScrewdriverWrench} className="text-lg" />
              </div>
              {s.price && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200 dir-ltr">
                  {money(s.price)} {isAr ? 'ج.م' : 'EGP'}
                </span>
              )}
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {isAr ? s.name_ar : s.name_en || s.name_ar}
            </h2>
            <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {isAr ? s.description_ar : s.description_en || s.description_ar}
            </p>
            <p className="mt-4 flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <FontAwesomeIcon icon={faClock} className="text-amber-500" />
              {t('services.duration')}: {s.duration_minutes} {t('services.minutes')}
            </p>
            <Link
              to={`/booking?service=${s.id}`}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-center font-bold text-slate-950 shadow-sm transition hover:bg-amber-600"
            >
              {t('services.book')}
              <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} className="text-xs" />
            </Link>
          </div>
        ))}
      </div>
    </section>
  )
}