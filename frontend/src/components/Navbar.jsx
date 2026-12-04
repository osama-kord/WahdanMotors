import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faBars,
  faSun,
  faMoon,
  faScrewdriverWrench,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'

export default function Navbar({ theme, onToggleTheme }) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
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

  // العميل يشوف: الرئيسية، خدمات، حجز، تواصل
  // الأدمن يشوف: كل ده + المفضلة + لوحة التحكم
  const links = [
    { to: '/',         label: t('nav.home') },
    { to: '/services', label: t('nav.services') },
    { to: '/booking',  label: t('nav.booking') },
    { to: '/contact',  label: t('nav.contact') },
    ...(isStaff
      ? [
          { to: '/admin',     label: t('nav.admin') },
        ]
      : []),
  ]

  const linkClass = ({ isActive }) =>
    `relative block rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
      isActive
        ? 'bg-orange-700 text-white shadow-md shadow-amber-200 dark:shadow-amber-900/30'
        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
    }`

  return (
    <header
      className={`sticky top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'border-b border-slate-200/80 bg-white/95 shadow-lg shadow-slate-200/40 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/95 dark:shadow-slate-900/40'
          : 'bg-white/80 backdrop-blur dark:bg-slate-900/80'
      }`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
        {/* logo */}
        <Link to="/" className="flex min-h-11 items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-md shadow-amber-200 dark:shadow-amber-900/40 transition group-hover:scale-105">
            <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white text-sm" />
          </div>
          <span className="text-lg font-black text-slate-900 dark:text-white">{t('brand')}</span>
        </Link>

        {/* desktop nav */}
        <nav className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>

        {/* actions: lang + theme + hamburger فقط */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={toggleLang}
            className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-bold text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-700 dark:hover:bg-amber-900/20"
          >
            {i18n.language === 'ar' ? 'EN' : 'عربي'}
          </button>

          <button
            onClick={onToggleTheme}
            aria-label="toggle theme"
            className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700 transition-all dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-amber-700 dark:hover:bg-amber-900/20"
          >
            <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
          </button>

          <button
            onClick={() => setOpen(!open)}
            aria-label="menu"
            className="min-h-11 min-w-11 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 md:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 transition hover:border-amber-300"
          >
            <FontAwesomeIcon icon={open ? faXmark : faBars} />
          </button>
        </div>
      </div>

      {/* mobile menu */}
      {open && (
        <nav className="flex flex-col gap-1 border-t border-slate-200 bg-white/95 px-4 py-3 md:hidden dark:border-slate-800 dark:bg-slate-900/95 backdrop-blur-xl animate-fade-up">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.to === '/'}
              className={linkClass}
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
