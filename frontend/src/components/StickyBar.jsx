import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCalendarCheck, faPhone } from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import { useTranslation } from 'react-i18next'
import { DEFAULT_WA_MESSAGE, waLink } from '../utils/whatsapp'

// شريط ثابت تحت الشاشة على الموبايل بس: اتصال، واتساب، حجز
export default function StickyBar({ site }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const phone = site?.phone || ''
  const wa = waLink(site?.whatsapp, DEFAULT_WA_MESSAGE)
  const item =
    'flex flex-1 items-center justify-center gap-2 py-3 text-sm font-black'
  return (
    <nav
      aria-label={isAr ? 'تواصل سريع' : 'Quick actions'}
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-slate-200 bg-white shadow-[0_-4px_16px_rgba(0,0,0,0.08)] md:hidden dark:border-slate-800 dark:bg-slate-900"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {phone && (
        <a href={`tel:${phone}`} className={`${item} text-slate-800 dark:text-slate-100`}>
          <FontAwesomeIcon icon={faPhone} className="text-amber-500" />
          {isAr ? 'اتصل' : 'Call'}
        </a>
      )}
      {wa && (
        <a href={wa} target="_blank" rel="noreferrer" className={`${item} text-green-700 dark:text-green-400`}>
          <FontAwesomeIcon icon={faWhatsapp} />
          {isAr ? 'واتساب' : 'WhatsApp'}
        </a>
      )}
      <Link to="/booking" className={`${item} bg-orange-700 text-white`}>
        <FontAwesomeIcon icon={faCalendarCheck} />
        {isAr ? 'احجز' : 'Book'}
      </Link>
    </nav>
  )
}
