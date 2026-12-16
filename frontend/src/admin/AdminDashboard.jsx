import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEye, faEyeSlash, faMoon, faSun } from '@fortawesome/free-solid-svg-icons'
import BrandLogo from '../components/BrandLogo'
import api from '../api/client'
import BookingsPanel from './BookingsPanel'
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
import SettingsSections from './SettingsSections'
import AccountPanel from './AccountPanel'
import { AddonsContext, OFF } from './addons'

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
              className={`${inputClass} pe-12`}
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
              className="absolute end-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
            </button>
          </div>
        </div>
        {state === 'error' && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{errorText}</p>}
        <Link to="/forgot" className="w-fit text-sm font-semibold text-plate-700 hover:underline dark:text-band">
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

export default function AdminDashboard({ theme, onToggleTheme }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [auth, setAuth] = useState('checking')
  const [openOrderId, setOpenOrderId] = useState(null)
  const [role, setRole] = useState('staff')
  const [addons, setAddons] = useState(OFF)
  const [catalog, setCatalog] = useState([])
  const stripRef = useRef(null)
  const activeTabRef = useRef(null)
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
    if (!wanted) return 'workOrders'
    return wanted === 'vehicles' ? 'customers' : wanted
  })

  // التاب المفتوح بيفضل في اللينك، فالريلود بيرجّعك لنفس المكان
  useEffect(() => {
    const url = new URL(window.location.href)
    if (url.searchParams.get('tab') === tabRaw) return
    url.searchParams.set('tab', tabRaw)
    window.history.replaceState({}, '', url)
  }, [tabRaw])

  useEffect(() => {
    api
      .get('/auth/me/')
      .then((res) => {
        setRole(res.data.role || 'staff')
        setAuth('in')
        reloadAddons()
      })
      .catch(() => setAuth('out'))
  }, [])

  // تاب الموبايل صف واحد بيتزح sideways؛ التاب النشط بيتظبط في النص من غير ما الصفحة تتنطط
  // (من غير deps: بيقرا الـrefs بعد كل رندر عشان مايلمسش متغيرات لسه متعرّفة)
  useEffect(() => {
    const el = activeTabRef.current
    const strip = stripRef.current
    if (!el || !strip) return
    const r = strip.getBoundingClientRect()
    if (r.bottom < 0 || r.top > window.innerHeight) return
    el.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  })

  const logout = async () => {
    await api.post('/auth/logout/')
    window.dispatchEvent(new Event('auth-change'))
    setAuth('out')
  }

  if (auth === 'checking') return null
  if (auth === 'out')
    return (
      <LoginForm
        onLogin={() => {
          api
            .get('/auth/me/')
            .then((res) => setRole(res.data.role || 'staff'))
            .catch(() => {})
          reloadAddons()
          setAuth('in')
        }}
      />
    )

  const isAdmin = role === 'admin'
  const allTabs = [
    ...(isAdmin ? [{ key: 'campaigns', label: t('admin.tabCampaigns') }, { key: 'stats', label: t('admin.tabStats') }] : []),
    { key: 'workOrders', label: t('admin.tabWorkOrders') },
    { key: 'inspections', label: t('admin.tabInspections') },
    { key: 'technicians', label: t('admin.tabTechnicians') },
    { key: 'quotations', label: t('admin.tabQuotations') },
    { key: 'warranty', label: t('admin.tabWarranty') },
    { key: 'bookings', label: t('admin.tabBookings') },
    { key: 'customers', label: t('admin.tabCustomers') },
    { key: 'parts', label: t('admin.tabParts') },
    { key: 'invoices', label: t('admin.tabInvoices') },
    { key: 'reminders', label: t('admin.tabReminders') },
    { key: 'account', label: t('admin.tabAccount') },
    ...(isAdmin
      ? [
          { key: 'accounting', label: t('admin.tabAccounting') },
          { key: 'location', label: t('admin.tabLocation') },
          { key: 'services', label: t('admin.tabServices') },
          { key: 'offers', label: t('admin.tabOffers') },
          { key: 'gallery', label: t('admin.tabGallery') },
          { key: 'settings', label: t('admin.tabSettings') },
          { key: 'audit', label: t('admin.tabAudit') },
        ]
      : []),
  ]

  const addonTab = { campaigns: 'campaigns', inspections: 'inspections', technicians: 'technicians', quotations: 'quotations', warranty: 'warranty', accounting: 'accounting', stats: 'stats', audit: 'audit' }
  const tabs = allTabs.filter((tb) => !addonTab[tb.key] || addons[addonTab[tb.key]])
  const byKey = Object.fromEntries(tabs.map((tb) => [tb.key, tb]))
  const tabKey = tabRaw === 'content' ? 'settings' : tabRaw
  const tab = byKey[tabKey] ? tabKey : 'workOrders'
  const groups = [
    { label: isAr ? 'التشغيل' : 'Operations', keys: ['workOrders', 'inspections', 'technicians', 'quotations', 'warranty', 'bookings', 'reminders'] },
    { label: isAr ? 'العملاء والعربيات' : 'Customers & cars', keys: ['customers'] },
    { label: isAr ? 'المخزون والفلوس' : 'Stock & money', keys: ['campaigns', 'parts', 'invoices', 'accounting', 'stats'] },
    { label: isAr ? 'الموقع' : 'Website', keys: ['location', 'services', 'offers', 'gallery'] },
    { label: isAr ? 'الإدارة' : 'Admin', keys: ['account', 'settings', 'audit'] },
  ]
    .map((g) => ({ ...g, items: g.keys.map((k) => byKey[k]).filter(Boolean) }))
    .filter((g) => g.items.length > 0)
  const toggleLang = () => {
    const next = isAr ? 'en' : 'ar'
    i18n.changeLanguage(next)
    localStorage.setItem('lang', next)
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
          {groups.map((g) => (
            <div key={g.label}>
              <p className="px-3 text-xs font-semibold text-slate-400">{g.label}</p>
              <div className="mt-1 grid gap-0.5">
                {g.items.map((tb) => (
                  <button
                    key={tb.key}
                    onClick={() => setTab(tb.key)}
                    aria-current={tab === tb.key ? 'page' : undefined}
                    className={`relative min-h-9 rounded-md px-3 py-1.5 text-start text-sm font-semibold transition-colors ${
                      tab === tb.key
                        ? 'bg-white/12 text-white before:absolute before:inset-y-1.5 before:start-0 before:w-[3px] before:rounded-full before:bg-band'
                        : 'text-slate-300 hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-white/10 pt-4">
          <button
            onClick={toggleLang}
            className="min-h-10 min-w-10 rounded-md bg-white/8 px-3 text-sm font-bold text-slate-200 hover:bg-white/15 hover:text-white"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
          <button
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? (isAr ? 'الوضع الفاتح' : 'Light mode') : (isAr ? 'الوضع الغامق' : 'Dark mode')}
            className="min-h-10 min-w-10 rounded-md bg-white/8 px-3 text-sm text-slate-200 hover:bg-white/15 hover:text-white"
          >
            <FontAwesomeIcon icon={theme === 'dark' ? faSun : faMoon} />
          </button>
          <button
            onClick={logout}
            className="min-h-10 flex-1 rounded-md bg-white/8 px-3 text-sm font-semibold text-slate-200 hover:bg-white/15 hover:text-white"
          >
            {t('admin.logout')}
          </button>
        </div>
      </aside>
      <div className="mx-auto min-w-0 max-w-[76rem] flex-1 px-4 py-6 sm:py-8 lg:px-10 lg:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {['workOrders', 'quotations', 'parts', 'invoices'].includes(tab) ? (
          <span className="text-sm font-bold text-slate-500 dark:text-slate-400 lg:hidden">{t('admin.title_' + tab)}</span>
        ) : (
          <h1 className="min-w-0 text-2xl font-extrabold text-slate-950 sm:text-3xl dark:text-white">{t(`admin.title_${tab}`)}</h1>
        )}
        <button
          onClick={logout}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
        >
          {t('admin.logout')}
        </button>
      </div>

      <div className="relative mb-6 mt-5 lg:hidden">
        <div
          ref={stripRef}
          className="flex gap-1 overflow-x-auto overscroll-x-contain border-b border-slate-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden dark:border-slate-800"
        >
          {tabs.map((tb) => (
            <button
              key={tb.key}
              ref={tab === tb.key ? activeTabRef : null}
              onClick={() => setTab(tb.key)}
              aria-current={tab === tb.key ? 'page' : undefined}
              className={`relative min-h-11 shrink-0 whitespace-nowrap px-3 text-sm font-semibold transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-[3px] after:rounded-full ${
                tab === tb.key
                  ? 'text-plate-700 after:bg-plate-700 dark:text-white dark:after:bg-band'
                  : 'text-slate-500 after:bg-transparent hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tb.label}
            </button>
          ))}
        </div>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-0 w-8 ${
            isAr
              ? 'left-0 bg-gradient-to-l from-slate-50 to-transparent dark:from-slate-950'
              : 'right-0 bg-gradient-to-r from-transparent to-slate-50 dark:to-slate-950'
          }`}
        />
      </div>

      {tab === 'campaigns' && isAdmin && <CampaignsPanel />}
      {tab === 'stats' && <StatsPanel />}
      {tab === 'audit' && <AuditPanel />}
      {tab === 'workOrders' && <WorkOrdersPanel openId={openOrderId} isAdmin={isAdmin} />}
      {tab === 'technicians' && addons.technicians && <TechniciansPanel isAdmin={isAdmin} />}
      {tab === 'warranty' && addons.warranty && <WarrantyPanel isAdmin={isAdmin} />}
      {tab === 'accounting' && addons.accounting && isAdmin && <AccountingPanel />}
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
          onOpenWorkOrder={(id) => {
            setOpenOrderId(id)
            setTab('workOrders')
          }}
        />
      )}
      {tab === 'customers' && <CustomersPanel />}
      {tab === 'reminders' && <RemindersPanel />}
      {tab === 'location' && <LocationPanel />}
      {tab === 'services' && <ServicesPanel />}
      {tab === 'offers' && <OffersPanel />}
      {tab === 'gallery' && <GalleryPanel />}
      {tab === 'settings' && <SettingsSections initial={tabRaw === 'content' ? 'pageText' : 'general'} />}
      {tab === 'account' && <AccountPanel />}
      </div>
    </section>
    </AddonsContext.Provider>
  )
}
