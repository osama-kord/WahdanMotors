import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import BookingsPanel from './BookingsPanel'
import CustomersPanel from './CustomersPanel'
import RemindersPanel from './RemindersPanel'
import LocationPanel from './LocationPanel'
import ServicesPanel from './ServicesPanel'
import GalleryPanel from './GalleryPanel'
import SiteContentPanel from './SiteContentPanel'
import WorkOrdersPanel from './WorkOrdersPanel'
import StatsPanel from './StatsPanel'
import AuditPanel from './AuditPanel'
import PartsPanel from './PartsPanel'
import InvoicesPanel from './InvoicesPanel'
import SettingsPanel from './SettingsPanel'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

function LoginForm({ onLogin }) {
  const { t } = useTranslation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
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
          placeholder={t('admin.username')}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
        />
        <input
          className={inputClass}
          type="password"
          placeholder={t('admin.password')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        {state === 'error' && <p className="text-sm text-red-500">{t('admin.loginError')}</p>}
        <button
          type="submit"
          disabled={state === 'loading'}
          className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          {state === 'loading' ? t('admin.loggingIn') : t('admin.login')}
        </button>
      </form>
    </section>
  )
}

export default function AdminDashboard() {
  const { t } = useTranslation()
  const [auth, setAuth] = useState('checking')
  const [openOrderId, setOpenOrderId] = useState(null)
  const [role, setRole] = useState('staff')
  // رابط قديم لتاب العربيات (?tab=vehicles) بيودّي لملف العملاء بدل ما يبقى صفحة فاضية
  const [tab, setTab] = useState(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab')
    return wanted === 'vehicles' ? 'customers' : 'workOrders'
  })

  useEffect(() => {
    api
      .get('/auth/me/')
      .then((res) => {
        setRole(res.data.role || 'staff')
        setAuth('in')
      })
      .catch(() => setAuth('out'))
  }, [])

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
          setAuth('in')
        }}
      />
    )

  const isAdmin = role === 'admin'
  const tabs = [
    ...(isAdmin ? [{ key: 'stats', label: t('admin.tabStats') }] : []),
    { key: 'workOrders', label: t('admin.tabWorkOrders') },
    { key: 'bookings', label: t('admin.tabBookings') },
    { key: 'customers', label: t('admin.tabCustomers') },
    { key: 'parts', label: t('admin.tabParts') },
    { key: 'invoices', label: t('admin.tabInvoices') },
    { key: 'reminders', label: t('admin.tabReminders') },
    ...(isAdmin
      ? [
          { key: 'content', label: t('admin.tabContent') },
          { key: 'location', label: t('admin.tabLocation') },
          { key: 'services', label: t('admin.tabServices') },
          { key: 'gallery', label: t('admin.tabGallery') },
          { key: 'settings', label: t('admin.tabSettings') },
          { key: 'audit', label: t('admin.tabAudit') },
        ]
      : []),
  ]

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {['workOrders', 'parts', 'invoices'].includes(tab) ? (
          <span className="text-sm font-bold text-slate-500">{t('admin.title_' + tab)}</span>
        ) : (
          <h1 className="min-w-0 text-2xl font-black sm:text-3xl">{t(`admin.title_${tab}`)}</h1>
        )}
        <button
          onClick={logout}
          className="min-h-11 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t('admin.logout')}
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={`whitespace-nowrap rounded-t-xl px-3 py-2 text-xs font-bold transition sm:px-5 sm:py-2.5 sm:text-sm ${
              tab === tb.key
                ? 'border-b-2 border-amber-500 text-orange-700 dark:text-amber-400'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === 'stats' && <StatsPanel />}
      {tab === 'audit' && <AuditPanel />}
      {tab === 'workOrders' && <WorkOrdersPanel openId={openOrderId} />}
      {tab === 'parts' && <PartsPanel />}
      {tab === 'invoices' && <InvoicesPanel />}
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
      {tab === 'content' && <SiteContentPanel />}
      {tab === 'location' && <LocationPanel />}
      {tab === 'services' && <ServicesPanel />}
      {tab === 'gallery' && <GalleryPanel />}
      {tab === 'settings' && <SettingsPanel />}
    </section>
  )
}
