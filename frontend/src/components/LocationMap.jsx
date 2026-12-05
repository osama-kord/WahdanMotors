import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLocationDot, faMapLocationDot } from '@fortawesome/free-solid-svg-icons'
import { Bidi, Ltr } from '../utils/bidi'
import { loadSiteInfo, openingHoursLines } from '../utils/siteInfo'

const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900'

export default function LocationMap() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [location, setLocation] = useState(null)
  const [loading, setLoading] = useState(true)

  const [site, setSite] = useState(null)

  useEffect(() => {
    let alive = true
    loadSiteInfo(isAr ? 'ar' : 'en').then((data) => {
      if (!alive) return
      setSite(data)
      setLocation(data?.location || null)
      setLoading(false)
    })
    return () => { alive = false }
  }, [isAr])

  if (loading) {
    return (
      <div className={cardClass}>
        <p className="text-slate-500 dark:text-slate-400">{t('contact.loading')}</p>
      </div>
    )
  }

  if (!location) {
    return (
      <div className={cardClass}>
        <h2 className="text-xl font-bold mb-3">{t('contact.locationTitle')}</h2>
        <p className="text-slate-500 dark:text-slate-400">{t('contact.noLocation')}</p>
      </div>
    )
  }

  const name = location.name
  const address = location.address
  const phone = site?.phone || location.phone
  const hoursLines = openingHoursLines(site?.opening_hours, isAr)
  const embedSrc = location.embed_url

  return (
    <div className={cardClass}>
      <h2 className="text-xl font-bold mb-3">{t('contact.locationTitle')}</h2>
      <div className="mb-4">
        <div className="flex items-start gap-3">
          <span className="text-amber-500 mt-0.5">
            <FontAwesomeIcon icon={faLocationDot} />
          </span>
          <div>
            <div className="font-semibold">{name}</div>
            <div className="text-slate-600 dark:text-slate-300 text-sm">{address}</div>
            {phone && (
              <div className="mt-1 text-slate-600 dark:text-slate-300 text-sm">
                <Ltr>{phone}</Ltr>
              </div>
            )}
            {hoursLines.length > 0 && (
              <div className="mt-2 text-slate-600 dark:text-slate-300 text-sm">
                {hoursLines.map((l) => <div key={l}><Bidi text={l} /></div>)}
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="mb-4 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden aspect-video dark:border-slate-800 dark:bg-slate-800">
        {embedSrc ? (
          <iframe
            src={embedSrc}
            title={name}
            className="w-full h-full map-embed"
            allowFullScreen
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        ) : (
          <div className="h-full flex items-center justify-center text-slate-500 dark:text-slate-400">
            {t('contact.noMap')}
          </div>
        )}
      </div>
      {location.google_maps_url && (
        <a
          href={location.google_maps_url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <span>
            <FontAwesomeIcon icon={faMapLocationDot} />
          </span>
          {t('contact.openInMaps')}
        </a>
      )}
    </div>
  )
}
