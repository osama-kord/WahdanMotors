import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faScrewdriverWrench,
  faPhone,
  faLocationDot,
  faClock,
  faArrowUp,
} from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp, faFacebook, faInstagram, faTiktok } from '@fortawesome/free-brands-svg-icons'
import { useTranslation } from 'react-i18next'

export default function Footer() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'

  const scrollTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const links = [
    { to: '/',         label: t('nav.home') },
    { to: '/services', label: t('nav.services') },
    { to: '/booking',  label: t('nav.booking') },
    { to: '/contact',  label: t('nav.contact') },
  ]

  const socials = [
    { icon: faWhatsapp, href: 'https://wa.me/201000000000', color: 'hover:bg-green-500', label: 'WhatsApp' },
    { icon: faFacebook, href: '#', color: 'hover:bg-blue-600',  label: 'Facebook' },
    { icon: faInstagram,href: '#', color: 'hover:bg-pink-600',  label: 'Instagram' },
    { icon: faTiktok,   href: '#', color: 'hover:bg-slate-600', label: 'TikTok' },
  ]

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
              {isAr
                ? 'ورشة صيانة سيارات احترافية — نقدم أفضل خدمات الصيانة بأجهزة حديثة وفريق متخصص.'
                : 'Professional car workshop — delivering top maintenance services with modern equipment and a skilled team.'}
            </p>
            <div className="flex gap-2">
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={s.label}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition-all hover:text-white hover:scale-110 ${s.color}`}
                >
                  <FontAwesomeIcon icon={s.icon} />
                </a>
              ))}
            </div>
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
                    className="text-sm text-slate-400 hover:text-amber-400 transition-colors flex items-center gap-2 group"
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
              <li className="flex items-start gap-3 text-sm text-slate-400">
                <FontAwesomeIcon icon={faLocationDot} className="text-amber-500 mt-0.5 flex-shrink-0" />
                <span>{isAr ? 'القاهرة، مصر' : 'Cairo, Egypt'}</span>
              </li>
              <li className="flex items-center gap-3 text-sm text-slate-400">
                <FontAwesomeIcon icon={faPhone} className="text-amber-500 flex-shrink-0" />
                <span dir="ltr">+20 100 000 0000</span>
              </li>
              <li className="flex items-start gap-3 text-sm text-slate-400">
                <FontAwesomeIcon icon={faClock} className="text-amber-500 mt-0.5 flex-shrink-0" />
                <span>{isAr ? 'السبت – الخميس: 9ص – 8م' : 'Sat–Thu: 9AM – 8PM'}</span>
              </li>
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
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-amber-500/20 transition hover:scale-105"
            >
              <FontAwesomeIcon icon={faScrewdriverWrench} />
              {t('landing.ctaPrimary')}
            </Link>
          </div>
        </div>

        {/* bottom bar */}
        <div className="border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} {t('brand')}. {isAr ? 'جميع الحقوق محفوظة.' : 'All rights reserved.'}
          </p>
          <button
            onClick={scrollTop}
            aria-label="Scroll to top"
            className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2 text-xs text-slate-400 hover:border-amber-500 hover:text-amber-400 transition-all"
          >
            <FontAwesomeIcon icon={faArrowUp} />
            {isAr ? 'للأعلى' : 'Back to top'}
          </button>
        </div>
      </div>
    </footer>
  )
}
