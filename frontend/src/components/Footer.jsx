import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faPhone,
  faMobileScreenButton,
  faLocationDot,
  faClock,
  faArrowUp,
} from '@fortawesome/free-solid-svg-icons'
import { faFacebookF, faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Bidi, Ltr } from '../utils/bidi'
import BrandLogo from './BrandLogo'
import { loadSiteInfo, openingHoursLines, pick, SLOGAN } from '../utils/siteInfo'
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
  const mobile = site?.mobile || ''
  const whatsapp = waLink(site?.whatsapp, DEFAULT_WA_MESSAGE)
  const footerText = pick(site?.content, 'footer_text', isAr)

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const links = [
    { to: '/',         label: t('nav.home') },
    { to: '/services', label: t('nav.services') },
    { to: '/offers',   label: t('nav.offers') },
    { to: '/booking',  label: t('nav.booking') },
    { to: '/contact',  label: t('nav.contact') },
  ]

  // روابط التواصل الاجتماعي بتظهر بس لما يبقى ليها عنوان حقيقي — مفيش روابط فاضية
  const socials = [
    whatsapp && { icon: faWhatsapp, href: whatsapp, color: 'hover:bg-green-600', label: 'WhatsApp' },
    site?.facebook && { icon: faFacebookF, href: site.facebook, color: 'hover:bg-[#1877F2]', label: 'Facebook' },
  ].filter(Boolean)

  return (
    <footer className="relative bg-slate-950 text-slate-300 overflow-hidden">
      <div aria-hidden="true" className="h-1.5 w-full bg-signal-500" />

      <div className="mx-auto max-w-6xl px-4 pt-16 pb-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4 mb-12">

          {/* brand */}
          <div>
            <div className="mb-5">
              <BrandLogo size="lg" onDark />
            </div>
            <p className="mb-5 max-w-xs text-sm leading-relaxed text-slate-400">
              <p className="mb-3 text-lg font-extrabold text-white">{isAr ? SLOGAN.ar : SLOGAN.en}</p>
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
                  className={`flex h-11 w-11 items-center justify-center rounded-lg bg-slate-800 text-slate-300 transition-colors hover:text-white ${s.color}`}
                >
                  <FontAwesomeIcon icon={s.icon} />
                </a>
              ))}
            </div>}
          </div>

          {/* quick links */}
          <div>
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              {isAr ? 'روابط سريعة' : 'Quick Links'}
            </h3>
            <ul>
              {links.map((l) => (
                <li key={l.to}>
                  <Link
                    to={l.to}
                    className="flex min-h-11 items-center text-sm text-slate-300 transition-colors hover:text-white"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* contact */}
          <div>
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              {isAr ? 'تواصل معنا' : 'Contact'}
            </h3>
            <ul className="space-y-3">
              {location?.address && (
                <li className="flex items-start gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={faLocationDot} className="mt-0.5 flex-shrink-0 text-band" />
                  <span>{location.address}</span>
                </li>
              )}
              {[[phone, faPhone], [mobile, faMobileScreenButton]].filter(([n]) => n).map(([n, icon]) => (
                <li key={n} className="flex items-center gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={icon} className="w-4 flex-shrink-0 text-band" />
                  <a href={`tel:${n}`} className="inline-flex min-h-11 items-center hover:text-signal-400"><Ltr>{n}</Ltr></a>
                </li>
              ))}
              {hoursLines.length > 0 && (
                <li className="flex items-start gap-3 text-sm text-slate-400">
                  <FontAwesomeIcon icon={faClock} className="mt-0.5 flex-shrink-0 text-band" />
                  <span>{hoursLines.map((l) => <span key={l} className="block"><Bidi text={l} /></span>)}</span>
                </li>
              )}
            </ul>
          </div>

          {/* CTA */}
          <div>
            <h3 className="mb-3 font-display text-sm font-bold text-white">
              {isAr ? 'احجز موعدك' : 'Book Now'}
            </h3>
            <p className="text-sm text-slate-400 mb-4">
              {isAr ? 'احجز صيانة سيارتك أونلاين بكل سهولة.' : 'Book your car maintenance online with ease.'}
            </p>
            <Link
              to="/booking"
              className="inline-flex min-h-11 items-center rounded-lg bg-signal-500 px-5 text-sm font-bold text-white transition-colors hover:bg-signal-600"
            >
              {t('landing.ctaPrimary')}
            </Link>
          </div>
        </div>

        {/* bottom bar */}
        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            © {new Date().getFullYear()} {t('brand')}. {isAr ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </p>
          <button
            onClick={scrollTop}
            aria-label="Scroll to top"
            className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-xs text-slate-400 transition-colors hover:bg-slate-900 hover:text-white"
          >
            <FontAwesomeIcon icon={faArrowUp} />
            {isAr ? 'للأعلى' : 'Back to top'}
          </button>
        </div>
      </div>
    </footer>
  )
}
