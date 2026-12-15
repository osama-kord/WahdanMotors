import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import BookingsPanel from './BookingsPanel'
import CustomersPanel from './CustomersPanel'
import Favorites from '../pages/Favorites'
import RemindersPanel from './RemindersPanel'
import LocationPanel from './LocationPanel'
import ServicesPanel from './ServicesPanel'
import GalleryPanel from './GalleryPanel'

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
        <div
          className="relative"
          onMouseEnter={() => setShowPassword(true)}
          onMouseLeave={() => setShowPassword(false)}
        >
          <input
            className={`${inputClass} pe-11`}
            dir="ltr"
            type={showPassword ? 'text' : 'password'}
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
            <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
          </span>
        </div>
        {state === 'error' && <p className="text-sm text-red-500">{t('admin.loginError')}</p>}
        <button
          type="submit"
          disabled={state === 'loading'}
          className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          {state === 'loading' ? t('admin.loggingIn') : t('admin.login')}
        </button>
        <div className="text-end">
          <Link
            to="/forgot-password"
            className="text-sm font-semibold text-amber-600 hover:text-amber-500 dark:text-amber-400 dark:hover:text-amber-300"
          >
            {t('admin.forgotPassword')}
          </Link>
        </div>
      </form>
    </section>
  )
}

export default function AdminDashboard() {
  const { t } = useTranslation()
  const [auth, setAuth] = useState('checking')
  const [role, setRole] = useState('staff')
  const [tab, setTab] = useState('bookings')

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
    { key: 'bookings', label: t('admin.tabBookings') },
    { key: 'customers', label: t('admin.tabCustomers') },
    { key: 'reminders', label: t('admin.tabReminders') },
    { key: 'favorites', label: t('admin.tabFavorites') },
    ...(isAdmin
      ? [
          { key: 'location', label: t('admin.tabLocation') },
          { key: 'services', label: t('admin.tabServices') },
          { key: 'gallery', label: t('admin.tabGallery') },
        ]
      : []),
  ]

  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black">{t(`admin.title_${tab}`)}</h1>
        <button
          onClick={logout}
          className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t('admin.logout')}
        </button>
      </div>

      <div className="mt-6 flex gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {tabs.map((tb) => (
          <button
            key={tb.key}
            onClick={() => setTab(tb.key)}
            className={`whitespace-nowrap rounded-t-xl px-5 py-2.5 text-sm font-bold transition ${
              tab === tb.key
                ? 'border-b-2 border-amber-500 text-amber-600 dark:text-amber-400'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {tab === 'bookings' && <BookingsPanel />}
      {tab === 'customers' && <CustomersPanel />}
      {tab === 'reminders' && <RemindersPanel />}
      {tab === 'favorites' && <Favorites />}
      {tab === 'location' && <LocationPanel />}
      {tab === 'services' && <ServicesPanel />}
      {tab === 'gallery' && <GalleryPanel />}
    </section>
  )
}
