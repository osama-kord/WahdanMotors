import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import BookingsPanel from './BookingsPanel'
import CustomersPanel from './CustomersPanel'
import RemindersPanel from './RemindersPanel'
import LocationPanel from './LocationPanel'
import ServicesPanel from './ServicesPanel'
import GalleryPanel from './GalleryPanel'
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
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

function LoginForm({ onLogin }) {
  const { t } = useTranslation()
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [state, setState] = useState('idle')

  const submit = async (e) => {
    e.preventDefault()
    setState('loading')
    try {
      await api.post('/auth/login/', { username, password })
      window.dispatchEvent(new Event('auth-change'))
      onLogin()
    } catch {
      setState('error')
    }
  }

  return (
    <section className="mx-auto max-w-sm px-4 py-20">
      <h1 className="text-2xl font-black">{t('admin.loginTitle')}</h1>
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <input
          className={inputClass}
          dir="ltr"
          placeholder="admin"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
        />
        <div className="relative">
          <input
            className={`${inputClass} pe-11`}
            dir="ltr"
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <span
            className="absolute end-3 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400"
            onMouseEnter={() => setShowPassword(true)}
            onMouseLeave={() => setShowPassword(false)}
          >
            <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
          </span>
        </div>
        {state === 'error' && <p className="text-sm text-red-700 dark:text-red-400">{t('admin.loginError')}</p>}
        <Link to="/forgot" className="text-sm font-semibold text-orange-700 hover:underline dark:text-amber-400">
          {t('admin.forgotPassword')}
        </Link>
        <button
          type="submit"
          disabled={state === 'loading'}
          className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
        >
          {state === 'loading' ? t('admin.loggingIn') : t('admin.login')}
        </button>
      </form>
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
    { label: isAr ? 'الموقع' : 'Website', keys: ['location', 'services', 'gallery'] },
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
    <section className="mx-auto max-w-6xl px-4 py-10 lg:flex lg:max-w-7xl lg:items-start lg:gap-8">
      <aside className="sticky top-6 hidden w-56 shrink-0 lg:block">
        <p className="px-3 text-lg font-black">{isAr ? 'وهدان موتورز' : 'Wahdan Motors'}</p>
        <Link
          to="/"
          className="mt-1 inline-flex min-h-11 items-center px-3 text-sm font-semibold text-orange-700 hover:underline dark:text-amber-400"
        >
          {isAr ? 'شوف الموقع' : 'View site'}
        </Link>
        <nav className="mt-2 grid gap-3" aria-label={isAr ? 'أقسام لوحة التحكم' : 'Dashboard sections'}>
          {groups.map((g) => (
            <div key={g.label}>
              <p className="px-3 text-xs font-bold text-slate-500 dark:text-slate-400">{g.label}</p>
              <div className="mt-1 grid gap-1">
                {g.items.map((tb) => (
                  <button
                    key={tb.key}
                    onClick={() => setTab(tb.key)}
                    aria-current={tab === tb.key ? 'page' : undefined}
                    className={`min-h-11 rounded-lg px-3 py-2 text-start text-sm font-bold transition lg:min-h-9 lg:py-1.5 ${
                      tab === tb.key
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                    }`}
                  >
                    {tb.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800">
          <button
            onClick={toggleLang}
            className="min-h-11 min-w-11 rounded-lg border border-slate-300 px-3 text-sm font-bold dark:border-slate-700"
          >
            {isAr ? 'EN' : 'عربي'}
          </button>
          <button
            onClick={onToggleTheme}
            aria-label="toggle theme"
            className="min-h-11 min-w-11 rounded-lg border border-slate-300 px-3 text-sm font-bold dark:border-slate-700"
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
          <button
            onClick={logout}
            className="min-h-11 flex-1 rounded-lg border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {t('admin.logout')}
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {['workOrders', 'quotations', 'parts', 'invoices'].includes(tab) ? (
          <span className="text-sm font-bold text-slate-500 dark:text-slate-400 lg:hidden">{t('admin.title_' + tab)}</span>
        ) : (
          <h1 className="min-w-0 text-2xl font-black sm:text-3xl">{t(`admin.title_${tab}`)}</h1>
        )}
        <button
          onClick={logout}
          className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t('admin.logout')}
        </button>
      </div>

      <div className="relative mt-6 lg:hidden">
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
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-t-xl px-3 py-2 text-xs font-bold transition sm:px-5 sm:py-2.5 sm:text-sm ${
                tab === tb.key
                  ? 'border-b-2 border-amber-500 text-orange-700 dark:text-amber-400'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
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
              ? 'left-0 bg-gradient-to-l from-white to-transparent dark:from-slate-950'
              : 'right-0 bg-gradient-to-r from-transparent to-white dark:to-slate-950'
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
      {tab === 'gallery' && <GalleryPanel />}
      {tab === 'settings' && <SettingsSections initial={tabRaw === 'content' ? 'pageText' : 'general'} />}
      {tab === 'account' && <AccountPanel />}
      </div>
    </section>
    </AddonsContext.Provider>
  )
}
