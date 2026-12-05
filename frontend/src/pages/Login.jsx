import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faEnvelope,
  faLock,
  faEye,
  faEyeSlash,
  faGear,
  faScrewdriverWrench,
  faArrowRight,
  faArrowLeft,
  faSpinner,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

export default function Login() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const navigate = useNavigate()
  const [form, setForm] = useState({ username: '', password: '' })
  const [showPass, setShowPass] = useState(false)
  const [state, setState] = useState('idle') // idle | loading | error
  const [errorMsg, setErrorMsg] = useState('')

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    if (!form.username || !form.password) {
      setErrorMsg(isAr ? 'ادخل اسم المستخدم وكلمة المرور' : 'Enter your username and password')
      setState('error')
      return
    }
    setState('loading')
    try {
      // الدخول على الفري تير بياخد وقت (cold start + تشفير الباسورد)، فبنمهله أطول
      await api.post('/auth/login/', { username: form.username, password: form.password }, { timeout: 60000 })
      window.dispatchEvent(new Event('auth-change'))
      navigate('/admin')
    } catch (err) {
      // لو المشكلة شبكة أو مهلة مش باسورد غلط، لازم نقول كده بدل رسالة مضللة
      const timedOut = err?.code === 'ECONNABORTED' || /timeout/i.test(err?.message || '')
      const offline = !err?.response
      setErrorMsg(
        timedOut || offline
          ? (isAr
              ? 'السيرفر بياخد وقت أطول من المعتاد. جرّب تدوس "دخول" تاني بعد لحظة.'
              : 'The server is taking longer than usual. Try signing in again in a moment.')
          : t('admin.loginError')
      )
      setState('error')
    }
  }

  const inputClass =
    'w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition-all focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900 dark:focus:ring-amber-900/30'

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-16 relative overflow-hidden">

      {/* decorative gears */}
      <FontAwesomeIcon icon={faGear} className="absolute -top-16 -right-16 text-[260px] text-amber-500/5 animate-spin-slow" />
      <FontAwesomeIcon icon={faGear} className="absolute -bottom-16 -left-16 text-[200px] text-amber-500/5 animate-spin-slow" style={{ animationDirection: 'reverse' }} />

      <div className="w-full max-w-md animate-fade-up">
        {/* logo card top */}
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-2xl shadow-orange-700/30 mb-4 animate-float">
            <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white text-2xl" />
          </div>
          <h1 className="text-2xl font-black text-white">{t('brand')}</h1>
          <p className="text-slate-400 text-sm mt-1">
            {isAr ? 'لوحة التحكم — تسجيل الدخول' : 'Admin Dashboard — Sign In'}
          </p>
        </div>

        {/* card */}
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl dark:bg-slate-900/60">
          <h2 className="text-xl font-black text-white mb-6">
            {isAr ? 'أهلاً بيك 👋' : 'Welcome back 👋'}
          </h2>

          <form onSubmit={submit} className="space-y-5" noValidate>
            {/* username */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t('admin.username')}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <FontAwesomeIcon icon={faEnvelope} />
                </span>
                <input
                  type="text"
                  value={form.username}
                  onChange={set('username')}
                  className={`${inputClass} ps-10`}
                  placeholder={isAr ? 'اسم المستخدم' : 'Username'}
                  autoComplete="username"
                />
              </div>
            </div>

            {/* password */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {t('admin.password')}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                  <FontAwesomeIcon icon={faLock} />
                </span>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  className={`${inputClass} ps-10 pe-12`}
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400 transition-colors"
                  tabIndex={-1}
                >
                  <FontAwesomeIcon icon={showPass ? faEyeSlash : faEye} />
                </button>
              </div>
            </div>

            {/* error */}
            {state === 'error' && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400 animate-fade-up">
                {errorMsg}
              </div>
            )}

            {/* submit */}
            <button
              type="submit"
              disabled={state === 'loading'}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-700 to-orange-800 py-3.5 text-base font-black text-white shadow-xl shadow-orange-700/30 transition-all hover:scale-[1.02] hover:shadow-orange-700/50 disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100 mt-2"
            >
              {state === 'loading' ? (
                <>
                  <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                  {t('admin.loggingIn')}
                </>
              ) : (
                <>
                  {t('admin.login')}
                  <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
                </>
              )}
            </button>
          </form>


          <div className="mt-4 text-center">
            <Link to="/forgot" className="text-sm font-semibold text-amber-400 hover:text-amber-300 transition-colors">
              {isAr ? 'نسيت كلمة المرور؟' : 'Forgot your password?'}
            </Link>
          </div>

          <div className="mt-3 text-center">
            <Link to="/" className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-400 transition-colors">
              {isAr ? '← الرجوع للموقع' : '← Back to website'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
