import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faBars, faEye, faEyeSlash, faMoon, faSun, faXmark } from '@fortawesome/free-solid-svg-icons'
import BrandLogo from '../components/BrandLogo'
import api from '../api/client'
import BookingsPanel from './BookingsPanel'
import SummaryPanel from './SummaryPanel'
import CustomersPanel from './CustomersPanel'
import RemindersPanel from './RemindersPanel'
import LocationPanel from './LocationPanel'
import ServicesPanel from './ServicesPanel'
import GalleryPanel from './GalleryPanel'
import OffersPanel from './OffersPanel'
import WorkOrdersPanel from './WorkOrdersPanel'
import CampaignsPanel from './CampaignsPanel'
import StatsPanel from './StatsPanel'
import AuditPanel from './AuditPanel'
import PartsPanel from './PartsPanel'
import InvoicesPanel from './InvoicesPanel'
import QuotationsPanel from './QuotationsPanel'
import InspectionsPanel from './InspectionsPanel'
import TechniciansPanel from './TechniciansPanel'
import AccountingPanel from './AccountingPanel'
import WarrantyPanel from './WarrantyPanel'
import SettingsPanel from './SettingsPanel'
import SiteContentPanel from './SiteContentPanel'
import PhotosPanel from './PhotosPanel'
import UsersPanel from './UsersPanel'
import AccountPanel from './AccountPanel'
import { AddonsContext, OFF } from './addons'
import { useBackClose } from '../utils/backStack'

const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

function LoginForm({ onLogin }) {
  const { t } = useTranslation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [state, setState] = useState('idle')
  const [errorText, setErrorText] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    if (!username.trim() || !password) {
      setErrorText(t('admin.loginError'))
      setState('error')
      return
    }
    setState('loading')
    try {
      await api.post('/auth/login/', { username: username.trim(), password })
      window.dispatchEvent(new Event('auth-change'))
      onLogin()
    } catch (err) {
      // 429 = محاولات كتير: السيرفر بيقول يستنى قد إيه، فنعرض رسالته بدل "بيانات غلط"
      const detail = err?.response?.data?.detail
      setErrorText(err?.response?.status === 429 && detail ? detail : t('admin.loginError'))
      setState('error')
    }
  }

  return (
    <section className="flex min-h-[calc(100vh-4rem)] items-center justify-center bg-slate-50 px-4 py-12 lg:min-h-screen dark:bg-slate-950">
      <div className="w-full max-w-sm">
      <div className="mb-8 flex justify-center"><BrandLogo size="lg" /></div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-2xl font-extrabold text-slate-950 dark:text-white">{t('admin.loginTitle')}</h1>
      <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
        <div>
          <label htmlFor="login-username" className="mb-1 block text-sm font-semibold">{t('admin.username')}</label>
          <input
            id="login-username"
            className={inputClass}
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
          />
        </div>
        <div>
          <label htmlFor="login-password" className="mb-1 block text-sm font-semibold">{t('admin.password')}</label>
          <div className="relative">
            <input
              id="login-password"
              className={`${inputClass} pr-12`}
              dir="ltr"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? t('admin.hidePassword') : t('admin.showPassword')}
              aria-pressed={showPassword}
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
            </button>
          </div>
        </div>
        {state === 'error' && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{errorText}</p>}
        <Link to="/forgot" className="w-fit py-2 text-sm font-semibold text-plate-700 hover:underline dark:text-band">
          {t('admin.forgotPassword')}
        </Link>
        <button
          type="submit"
          disabled={state === 'loading'}
          className="min-h-12 rounded-lg bg-signal-500 px-6 font-bold text-white hover:bg-signal-600 disabled:opacity-60"
        >
          {state === 'loading' ? t('admin.loggingIn') : t('admin.login')}
        </button>
      </form>
      </div>
      </div>
    </section>
  )
}

// كل دقيقة بنسأل السيرفر عن ملخص النهارده، عشان رقم الحجوزات الجديدة يبان من غير ريلود
const OVERVIEW_POLL_MS = 60_000

function CountBadge({ n, label }) {
  if (!n) return null
  return (
    <span
      aria-label={label}
      className="ms-auto inline-grid min-w-5 place-items-center rounded-full bg-signal-500 px-1.5 text-[11px] font-extrabold leading-5 text-white"
    >
      <bdi dir="ltr">{n > 99 ? '99+' : n}</bdi>
    </span>
  )
}

export default function AdminDashboard({ theme, onToggleTheme }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [auth, setAuth] = useState('checking')
  const [openOrderId, setOpenOrderId] = useState(null)
  const [me, setMe] = useState({ role: 'staff', permissions: [] })
  const [addons, setAddons] = useState(OFF)
  const [catalog, setCatalog] = useState([])
  const [overview, setOverview] = useState(null)
  const [bookingsFilter, setBookingsFilter] = useState('all')
  const [auditRange, setAuditRange] = useState({ from: '', to: '' }) // من «السجل الكامل» في الملخص
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef(null)
  const menuCloseRef = useRef(null)
  useBackClose(menuOpen, () => setMenuOpen(false))
  // الإضافات من السيرفر: الحالة + الاسم والوصف. أي إضافة جديدة بتظهر في الإعدادات لوحدها.
  const reloadAddons = () =>
    api
      .get('/admin/addons/')
      .then((res) => {
        setAddons({ ...OFF, ...res.data.addons })
        setCatalog(res.data.catalog || [])
      })
      .catch(() => {})
  // ?tab= بيفتح نفس التاب بعد الريلود وبيسهّل مشاركة اللينك،
  // ورابط تابات قديمة (?tab=vehicles) بيفضل شغال ويودّي لملف العملاء
  const [tabRaw, setTab] = useState(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    if (!wanted) return 'bookings'
    return wanted === 'vehicles' ? 'customers' : wanted
  })

  // التاب المفتوح بيفضل في اللينك، فالريلود بيرجّعك لنفس المكان.
  // وكل تنقّل بين الأقسام خطوة في الـ history: زرار الرجوع يرجّعك للقسم اللي قبله، مش برّه اللوحة.
  const firstTabSync = useRef(true)
  useEffect(() => {
    const url = new URL(window.location.href)
    const first = firstTabSync.current
    firstTabSync.current = false
    if (url.searchParams.get('tab') === tabRaw) return
    url.searchParams.set('tab', tabRaw)
    const { overlayDepth, ...state } = window.history.state || {}
    // أول فتح، أو التنقّل جه من جوّه قائمة/فورم مفتوح: نستعمل نفس الخطوة بدل ما نزوّد واحدة
    if (first || overlayDepth) window.history.replaceState(state, '', url)
    else window.history.pushState(state, '', url)
  }, [tabRaw])

  // زرار الرجوع/التقدّم: نفتح القسم اللي في اللينك
  useEffect(() => {
    const onPop = () => {
      const wanted = new URLSearchParams(window.location.search).get('tab') || 'bookings'
      setTab(wanted === 'vehicles' ? 'customers' : wanted)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    api
      .get('/auth/me/')
      .then((res) => {
        setMe(res.data)
        setAuth('in')
        reloadAddons()
      })
      .catch(() => setAuth('out'))
  }, [])

  // السيرفر رفض طلب: لو الجلسة خلصت نرجع لشاشة الدخول، ولو الصلاحيات اتغيرت القايمة تتحدّث
  useEffect(() => {
    if (auth !== 'in') return undefined
    const check = () =>
      api.get('/auth/me/').then((res) => setMe(res.data)).catch((err) => {
        if (err?.response?.status !== 401) return
        setMenuOpen(false)
        setAuth('out')
        window.dispatchEvent(new Event('auth-change'))
      })
    window.addEventListener('admin-forbidden', check)
    return () => window.removeEventListener('admin-forbidden', check)
  }, [auth])

  const loadOverview = useCallback(() => {
    api
      .get('/admin/overview/')
      .then((res) => setOverview(res.data))
      .catch(() => {})
  }, [])

  // الملخص بيتحدّث: أول ما تدخل، كل دقيقة (لو الصفحة ظاهرة)، مع كل تنقّل، وبعد أي تغيير في الحجوزات
  useEffect(() => {
    if (auth !== 'in') return undefined
    loadOverview()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') loadOverview()
    }, OVERVIEW_POLL_MS)
    const onVisible = () => document.visibilityState === 'visible' && loadOverview()
    window.addEventListener('overview-refresh', loadOverview)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('overview-refresh', loadOverview)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [auth, loadOverview])

  // قائمة الموبايل: Esc بيقفلها، والصفحة اللي وراها ماتتحركش وهي مفتوحة
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    menuCloseRef.current?.focus()
    const opener = menuButtonRef.current
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [menuOpen])

  const logout = async () => {
    await api.post('/auth/logout/')
    window.dispatchEvent(new Event('auth-change'))
    setMenuOpen(false)
    setAuth('out')
  }

  if (auth === 'checking') return null
  if (auth === 'out')
    return (
      <LoginForm
        onLogin={() => {
          api
            .get('/auth/me/')
            .then((res) => {
              setMe(res.data)
              reloadAddons()
              setAuth('in')
            })
            .catch(() => {})
        }}
      />
    )

  const isAdmin = me.role === 'admin'
  const can = (key) => isAdmin || me.permissions?.includes(key)
  // [التاب، الصلاحية اللي بتفتحه]. null = لأي حد، 'admin' = للمدير بس. السيرفر بيطبّق نفس الكلام (Permissions.php)
  const allTabs = [
    ['summary', 'reports'], ['campaigns', 'reports'], ['stats', 'reports'], ['audit', 'audit'],
    ['workOrders', 'workOrders'], ['inspections', 'inspections'], ['technicians', 'technicians'],
    ['quotations', 'quotations'], ['warranty', 'warranty'], ['bookings', 'bookings'], ['customers', 'customers'],
    ['parts', 'parts'], ['invoices', 'invoices'], ['reminders', 'reminders'], ['accounting', 'accounting'],
    ['photos', 'website'], ['location', 'website'], ['hours', 'website'], ['services', 'website'],
    ['offers', 'website'], ['gallery', 'website'], ['content', 'website'],
    ['account', null], ['users', 'admin'], ['settings', 'admin'],
  ]
    .filter(([, need]) => need === null || (need === 'admin' ? isAdmin : can(need)))
    .map(([key]) => ({ key, label: t(`admin.tab${key[0].toUpperCase()}${key.slice(1)}`) }))

  const addonTab = { campaigns: 'campaigns', inspections: 'inspections', technicians: 'technicians', quotations: 'quotations', warranty: 'warranty', accounting: 'accounting', stats: 'stats', audit: 'audit' }
  const tabs = allTabs.filter((tb) => !addonTab[tb.key] || addons[addonTab[tb.key]])
  const byKey = Object.fromEntries(tabs.map((tb) => [tb.key, tb]))
  const groups = [
    { label: isAr ? 'التشغيل' : 'Operations', keys: ['bookings', 'workOrders', 'inspections', 'technicians', 'quotations', 'warranty', 'reminders'] },
    { label: isAr ? 'العملاء والعربيات' : 'Customers & cars', keys: ['customers'] },
    { label: isAr ? 'التقارير' : 'Reports', keys: ['summary', 'stats', 'audit'] },
    { label: isAr ? 'المخزون والفلوس' : 'Stock & money', keys: ['campaigns', 'parts', 'invoices', 'accounting'] },
    { label: isAr ? 'الموقع' : 'Website', keys: ['photos', 'location', 'hours', 'services', 'offers', 'gallery', 'content'] },
    { label: isAr ? 'الإدارة' : 'Admin', keys: ['account', 'users', 'settings'] },
  ]
    .map((g) => ({ ...g, items: g.keys.map((k) => byKey[k]).filter(Boolean) }))
    .filter((g) => g.items.length > 0)
  // ?tab=home القديم (أو أي تاب مقفول) بيفتح أول قسم مسموح: الحجوزات لو موجودة
  const tab = byKey[tabRaw] ? tabRaw : groups[0].items[0].key
  const toggleLang = () => {
    const next = isAr ? 'en' : 'ar'
    i18n.changeLanguage(next)
    localStorage.setItem('lang', next)
  }

  const pending = overview?.pending_bookings || 0
  const pendingLabel = isAr ? `${pending} حجز جديد` : `${pending} new booking(s)`

  // التنقّل من القائمة بيرجّع فلتر الحجوزات لـ"الكل"
  const navigate = (key, opts = {}) => {
    setBookingsFilter(opts.bookingsFilter || 'all')
    setAuditRange({ from: '', to: '' })
    setTab(key)
    setMenuOpen(false)
    window.scrollTo({ top: 0 })
  }

  const navButtons = (variant) =>
    groups.map((g) => (
      <div key={g.label || 'top'}>
        {g.label && (
          <p className={`px-3 text-xs font-semibold ${variant === 'side' ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'}`}>{g.label}</p>
        )}
        <div className={`grid gap-0.5 ${g.label ? 'mt-1' : ''}`}>
          {g.items.map((tb) => {
            const active = tab === tb.key
            const cls =
              variant === 'side'
                ? active
                  ? 'bg-white/12 text-white before:absolute before:inset-y-1.5 before:start-0 before:w-[3px] before:rounded-full before:bg-band'
                  : 'text-slate-300 hover:bg-white/6 hover:text-white'
                : active
                  ? 'bg-plate-50 text-plate-700 dark:bg-white/10 dark:text-white'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5'
            return (
              <button
                key={tb.key}
                onClick={() => navigate(tb.key)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex items-center gap-2 rounded-md px-3 text-start font-semibold transition-colors ${
                  variant === 'side' ? 'min-h-9 py-1.5 text-sm' : 'min-h-11 py-2 text-base'
                } ${cls}`}
              >
                {tb.label}
                {tb.key === 'bookings' && <CountBadge n={pending} label={pendingLabel} />}
              </button>
            )
          })}
        </div>
      </div>
    ))

  const prefButtons = (variant) => {
    const btn =
      variant === 'side'
        ? 'min-h-10 rounded-md bg-white/8 px-3 text-sm text-slate-200 hover:bg-white/15 hover:text-white'
        : 'min-h-11 rounded-lg border border-slate-300 px-3 text-sm text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
    return (
      <>
        <button onClick={toggleLang} className={`${btn} min-w-10 font-bold`}>
          {isAr ? 'EN' : 'عربي'}
        </button>
        <button
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? (isAr ? 'الوضع الفاتح' : 'Light mode') : (isAr ? 'الوضع الغامق' : 'Dark mode')}
          className={`${btn} min-w-10`}
        >
          <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
        </button>
        <button onClick={logout} className={`${btn} flex-1 font-semibold`}>
          {t('admin.logout')}
        </button>
      </>
    )
  }

  return (
    <AddonsContext.Provider value={{ addons, catalog, reload: reloadAddons }}>
    <section className="min-h-screen bg-slate-50 lg:flex lg:items-start dark:bg-slate-950">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto bg-slate-900 px-3 py-5 text-white lg:flex dark:border-e dark:border-white/10 dark:bg-slate-950">
        <div className="px-2">
          <BrandLogo onDark />
          <Link
            to="/"
            className="mt-2 flex min-h-9 items-center text-sm font-medium text-slate-300 hover:text-white"
          >
            {isAr ? 'شوف الموقع' : 'View site'}
          </Link>
        </div>
        <nav className="mt-4 grid flex-1 content-start gap-4" aria-label={isAr ? 'أقسام لوحة التحكم' : 'Dashboard sections'}>
          {navButtons('side')}
        </nav>
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-white/10 pt-4">{prefButtons('side')}</div>
      </aside>

      {/* شريط الموبايل: زرار القائمة + اسم القسم المفتوح */}
      <div className="sticky top-[65px] z-40 flex items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2 backdrop-blur lg:hidden dark:border-slate-800 dark:bg-slate-950/95">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-expanded={menuOpen}
          aria-controls="admin-mobile-menu"
          className="relative flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-bold dark:border-slate-700"
        >
          <FontAwesomeIcon icon={faBars} />
          {isAr ? 'الأقسام' : 'Menu'}
          {pending > 0 && (
            <span aria-label={pendingLabel} className="absolute -top-1.5 -end-1.5 grid min-w-5 place-items-center rounded-full bg-signal-500 px-1 text-[11px] font-extrabold leading-5 text-white">
              <bdi dir="ltr">{pending > 99 ? '99+' : pending}</bdi>
            </span>
          )}
        </button>
        <span className="min-w-0 truncate text-sm font-bold text-slate-500 dark:text-slate-400">{byKey[tab]?.label}</span>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label={isAr ? 'أقسام لوحة التحكم' : 'Dashboard sections'} id="admin-mobile-menu">
          <button type="button" aria-label={isAr ? 'اقفل القائمة' : 'Close menu'} tabIndex={-1} onClick={() => setMenuOpen(false)} className="absolute inset-0 bg-slate-950/50" />
          <div className="absolute inset-y-0 start-0 flex w-[min(20rem,88vw)] flex-col overflow-y-auto bg-white px-3 py-4 shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3 px-2">
              <BrandLogo />
              <button
                ref={menuCloseRef}
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label={isAr ? 'اقفل القائمة' : 'Close menu'}
                className="grid size-11 place-items-center rounded-lg text-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
            <Link to="/" replace className="mt-1 flex min-h-11 items-center px-2 text-sm font-semibold text-plate-700 dark:text-signal-400">
              {isAr ? 'شوف الموقع' : 'View site'}
            </Link>
            <nav className="mt-2 grid content-start gap-4">{navButtons('sheet')}</nav>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">{prefButtons('sheet')}</div>
          </div>
        </div>
      )}

      <div className="mx-auto min-w-0 max-w-[76rem] flex-1 px-4 py-6 sm:py-8 lg:px-10 lg:py-10">
      {['workOrders', 'quotations', 'parts', 'invoices'].includes(tab) ? (
        <span className="sr-only">{t('admin.title_' + tab)}</span>
      ) : (
        <h1 className="min-w-0 text-2xl font-extrabold text-slate-950 sm:text-3xl dark:text-white">{t(`admin.title_${tab}`)}</h1>
      )}

      {tab === 'campaigns' && <CampaignsPanel />}
      {tab === 'stats' && <StatsPanel />}
      {tab === 'summary' && (
        <SummaryPanel
          onNavigate={navigate}
          onOpenAudit={byKey.audit ? (range) => { setAuditRange(range); setTab('audit') } : null}
        />
      )}
      {tab === 'audit' && <AuditPanel key={`${auditRange.from}-${auditRange.to}`} initialFrom={auditRange.from} initialTo={auditRange.to} />}
      {tab === 'workOrders' && <WorkOrdersPanel openId={openOrderId} isAdmin={isAdmin} />}
      {tab === 'technicians' && addons.technicians && <TechniciansPanel isAdmin={isAdmin} />}
      {tab === 'warranty' && addons.warranty && <WarrantyPanel isAdmin={isAdmin} />}
      {tab === 'accounting' && addons.accounting && <AccountingPanel />}
      {tab === 'parts' && <PartsPanel />}
      {tab === 'invoices' && <InvoicesPanel />}
      {tab === 'inspections' && addons.inspections && (
        <InspectionsPanel
          onOpenWorkOrder={(id) => {
            setOpenOrderId(id)
            setTab('workOrders')
          }}
        />
      )}
      {tab === 'quotations' && addons.quotations && (
        <QuotationsPanel
          onOpenWorkOrder={(id) => {
            setOpenOrderId(id)
            setTab('workOrders')
          }}
        />
      )}
      {tab === 'bookings' && (
        <BookingsPanel
          key={bookingsFilter}
          initialFilter={bookingsFilter}
          isAdmin={isAdmin}
          onOpenWorkOrder={(id) => {
            setOpenOrderId(id)
            setTab('workOrders')
          }}
        />
      )}
      {tab === 'customers' && <CustomersPanel />}
      {tab === 'reminders' && <RemindersPanel />}
      {tab === 'location' && <LocationPanel />}
      {tab === 'hours' && <SettingsPanel section="hours" />}
      {tab === 'services' && <ServicesPanel />}
      {tab === 'offers' && <OffersPanel />}
      {tab === 'gallery' && <GalleryPanel />}
      {tab === 'photos' && <PhotosPanel onNavigate={navigate} />}
      {tab === 'users' && <UsersPanel onNavigate={navigate} />}
      {tab === 'content' && <SiteContentPanel onNavigate={navigate} />}
      {tab === 'settings' && <SettingsPanel section="general" />}
      {tab === 'account' && <AccountPanel />}
      </div>
    </section>
    </AddonsContext.Provider>
  )
}
