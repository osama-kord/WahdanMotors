import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBars,
  faSun,
  faMoon,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import BrandLogo from './BrandLogo'
import { useBackClose } from '../utils/backStack'

export default function Navbar({ theme, onToggleTheme }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  useBackClose(open, () => setOpen(false))
  const [role, setRole] = useState(null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    const check = () =>
      api
        .get('/auth/me/')
        .then((res) => setRole(res.data.role || 'staff'))
        .catch(() => setRole(null))
    check()
    window.addEventListener('auth-change', check)
    return () => window.removeEventListener('auth-change', check)
  }, [])

  const isStaff = role === 'admin' || role === 'staff'

  const toggleLang = () => {
    const next = i18n.language === 'ar' ? 'en' : 'ar'
    i18n.changeLanguage(next)
    localStorage.setItem('lang', next)
  }

  // العميل يشوف: الرئيسية، خدمات، عروض، حجز، تواصل
  // الأدمن يشوف: كل ده + المفضلة + لوحة التحكم
  const links = [
    { to: '/',         label: t('nav.home') },
    { to: '/services', label: t('nav.services') },
    { to: '/offers',   label: t('nav.offers') },
    { to: '/booking',  label: t('nav.booking') },
    { to: '/contact',  label: t('nav.contact') },
    ...(isStaff
      ? [
          { to: '/admin',     label: t('nav.admin') },
        ]
      : []),
  ]

  const linkClass = ({ isActive }) =>
    `relative flex min-h-11 items-center px-3 text-[15px] font-semibold transition-colors after:absolute after:inset-x-3 after:-bottom-px after:h-[3px] after:rounded-full after:transition-colors ${
      isActive
        ? 'text-plate-700 after:bg-plate-700 dark:text-white dark:after:bg-signal-400'
        : 'text-slate-600 after:bg-transparent hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
    }`
  const mobileLinkClass = ({ isActive }) =>
    `flex min-h-12 items-center rounded-lg px-3 text-base font-semibold ${
      isActive
        ? 'bg-plate-50 text-plate-700 dark:bg-slate-800 dark:text-white'
        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
    }`
  const iconBtn =
    'flex min-h-11 min-w-11 items-center justify-center rounded-lg text-sm font-bold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'

  return (
    <header
      className={`sticky top-0 z-50 border-b bg-white/95 backdrop-blur transition-shadow dark:bg-slate-950/95 ${
        scrolled ? 'border-slate-200 shadow-[0_1px_0_rgba(14,15,18,0.04),0_8px_24px_-16px_rgba(14,15,18,0.25)] dark:border-slate-800' : 'border-slate-200/70 dark:border-slate-800/70'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4">
        <Link to="/" aria-label={t('brand')} className="flex min-h-11 items-center">
          <BrandLogo />
        </Link>

        <nav aria-label={i18n.language === 'ar' ? 'الرئيسية' : 'Main'} className="hidden h-full items-stretch lg:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1">
          <button onClick={toggleLang} className={iconBtn} lang={i18n.language === 'ar' ? 'en' : 'ar'}>
            {i18n.language === 'ar' ? 'EN' : 'عربي'}
          </button>
          <button
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? (i18n.language === 'ar' ? 'الوضع الفاتح' : 'Light mode') : (i18n.language === 'ar' ? 'الوضع الغامق' : 'Dark mode')}
            className={iconBtn}
          >
            <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
          </button>
          <Link
            to="/booking"
            className="ms-2 hidden min-h-11 items-center rounded-lg bg-signal-500 px-4 text-sm font-bold text-white transition-colors hover:bg-signal-600 lg:inline-flex"
          >
            {t('landing.ctaPrimary')}
          </Link>
          <button
            onClick={() => setOpen(!open)}
            aria-label={i18n.language === 'ar' ? 'القائمة' : 'Menu'}
            aria-expanded={open}
            className={`${iconBtn} lg:hidden`}
          >
            <FontAwesomeIcon icon={open ? faXmark : faBars} />
          </button>
        </div>
      </div>

      {open && (
        <nav className="flex flex-col gap-1 border-t border-slate-200 bg-white px-4 py-3 lg:hidden dark:border-slate-800 dark:bg-slate-950">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={mobileLinkClass}
              replace
              onClick={() => setOpen(false)}
            >
              {l.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  )
}
