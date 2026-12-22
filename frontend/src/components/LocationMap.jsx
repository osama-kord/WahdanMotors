import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faLocationDot, faMapLocationDot } from '@fortawesome/free-solid-svg-icons'
import { faFacebookF } from '@fortawesome/free-brands-svg-icons'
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
  const mobile = site?.mobile || location.mobile
  const facebook = site?.facebook || location.facebook_url
  const hoursLines = openingHoursLines(site?.opening_hours, isAr)
  const embedSrc = location.embed_url

  return (
    <div className={cardClass}>
      <h2 className="text-xl font-bold mb-3">{t('contact.locationTitle')}</h2>
      <div className="mb-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 text-plate-600 dark:text-band">
            <FontAwesomeIcon icon={faLocationDot} />
          </span>
          <div>
            <div className="font-semibold">{name}</div>
            <div className="text-slate-600 dark:text-slate-300 text-sm">{address}</div>
            {[phone, mobile].filter(Boolean).map((n) => (
              <a key={n} href={`tel:${n}`} className="block w-fit py-1.5 text-slate-600 hover:text-plate-700 dark:text-slate-300 text-sm">
                <Ltr>{n}</Ltr>
              </a>
            ))}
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
      <div className="flex flex-wrap gap-2">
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
      {facebook && (
        <a
          href={facebook}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <FontAwesomeIcon icon={faFacebookF} className="text-[#1877F2] dark:text-[#5b9dff]" />
          {isAr ? 'صفحتنا على فيسبوك' : 'Our Facebook page'}
        </a>
      )}
      </div>
    </div>
  )
}
