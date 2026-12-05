import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faScrewdriverWrench,
  faPhone,
  faLocationDot,
  faClock,
  faArrowUp,
} from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bidi, Ltr } from '../utils/bidi'
import { loadSiteInfo, openingHoursLines, pick } from '../utils/siteInfo'
import { DEFAULT_WA_MESSAGE, waLink } from '../utils/whatsapp'

export default function Footer() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [site, setSite] = useState(null)

  useEffect(() => {
    let alive = true
    loadSiteInfo(isAr ? 'ar' : 'en').then((data) => {
      if (alive) setSite(data)
    })
    return () => { alive = false }
  }, [isAr])

  const location = site?.location || null
  const hoursLines = openingHoursLines(site?.opening_hours, isAr)
  const phone = site?.phone || ''
  const whatsapp = waLink(site?.whatsapp, DEFAULT_WA_MESSAGE)
  const footerText = pick(site?.content, 'footer_text', isAr)

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const links = [
    { to: '/',         label: t('nav.home') },
    { to: '/services', label: t('nav.services') },
    { to: '/booking',  label: t('nav.booking') },
    { to: '/contact',  label: t('nav.contact') },
  ]

  // روابط التواصل الاجتماعي بتظهر بس لما يبقى ليها عنوان حقيقي — مفيش روابط فاضية
  const socials = whatsapp
    ? [{ icon: faWhatsapp, href: whatsapp, color: 'hover:bg-green-500', label: 'WhatsApp' }]
    : []

  return (
    <footer className="relative bg-slate-950 text-slate-300 overflow-hidden">
      {/* top wave */}
      <div className="h-1 w-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600" />

      <div className="mx-auto max-w-6xl px-4 pt-16 pb-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 mb-12">

          {/* brand */}
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600">
                <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white" />
              </div>
              <span className="text-xl font-black text-white">{t('brand')}</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-400 mb-5">
              {footerText}
            </p>
            {socials.length > 0 && <div className="flex gap-2">
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  className={`flex h-11 w-11 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition-all hover:text-white hover:scale-110 ${s.color}`}
                >
                  <FontAwesomeIcon icon={s.icon} />
                </a>
              ))}
            </div>}
          </div>

          {/* quick links */}
          <div>
            <h3 className="font-black text-white mb-4 text-sm uppercase tracking-wider">
              {isAr ? 'روابط سريعة' : 'Quick Links'}
            </h3>
            <ul className="space-y-2.5">
              {links.map((l) => (
                <li key={l.to}>
                  <Link
                    to={l.to}
                    className="text-sm text-slate-400 hover:text-amber-400 transition-colors flex min-h-11 items-center gap-2 group"
                  >
                    <span className="h-px w-4 bg-amber-500/40 group-hover:w-6 group-hover:bg-amber-400 transition-all" />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* contact */}
          <div>
            <h3 className="font-black text-white mb-4 text-sm uppercase tracking-wider">
              {isAr ? 'تواصل معنا' : 'Contact'}
            </h3>
            <ul className="space-y-3">
              {location?.address && (
                <li className="flex items-start gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={faLocationDot} className="text-amber-500 mt-0.5 flex-shrink-0" />
                  <span>{location.address}</span>
                </li>
              )}
              {phone && (
                <li className="flex items-center gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={faPhone} className="text-amber-500 flex-shrink-0" />
                  <a href={`tel:${phone}`} className="inline-flex min-h-11 items-center hover:text-amber-400"><Ltr>{phone}</Ltr></a>
                </li>
              )}
              {hoursLines.length > 0 && (
                <li className="flex items-start gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={faClock} className="text-amber-500 mt-0.5 flex-shrink-0" />
                  <span>{hoursLines.map((l) => <span key={l} className="block"><Bidi text={l} /></span>)}</span>
                </li>
              )}
            </ul>
          </div>

          {/* CTA */}
          <div>
            <h3 className="font-black text-white mb-4 text-sm uppercase tracking-wider">
              {isAr ? 'احجز موعدك' : 'Book Now'}
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              {isAr ? 'احجز صيانة سيارتك أونلاين بكل سهولة.' : 'Book your car maintenance online with ease.'}
            </p>
            <Link
              to="/booking"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-orange-700 to-orange-800 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-amber-500/20 transition hover:scale-105"
            >
              <FontAwesomeIcon icon={faScrewdriverWrench} />
              {t('landing.ctaPrimary')}
            </Link>
          </div>
        </div>

        {/* bottom bar */}
        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            © {new Date().getFullYear()} {t('brand')}. {isAr ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </p>
          <button
            onClick={scrollTop}
            aria-label="Scroll to top"
            className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-xs text-slate-400 hover:border-amber-500 hover:text-amber-400 transition-all"
          >
            <FontAwesomeIcon icon={faArrowUp} />
            {isAr ? 'للأعلى' : 'Back to top'}
          </button>
        </div>
      </div>
    </footer>
  )
}
