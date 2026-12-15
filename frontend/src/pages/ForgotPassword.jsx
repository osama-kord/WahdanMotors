import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faEnvelope,
  faKey,
  faLock,
  faSpinner,
  faScrewdriverWrench,
  faCircleCheck,
  faEye,
  faEyeSlash,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

export default function ForgotPassword() {
  const { t } = useTranslation()
  const [step, setStep] = useState('email') // email | code | password | done
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const inputClass =
    'w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition-all focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900 dark:focus:ring-amber-900/30'

  const submitClass =
    'w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 py-3.5 text-base font-black text-white shadow-xl shadow-amber-500/30 transition-all hover:scale-[1.02] hover:shadow-amber-500/50 disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100'

  const fail = (err, fallback) => {
    setError(err?.response?.status === 429 ? t('admin.tooManyAttempts') : fallback)
  }

  const sendCode = async (e) => {
    e.preventDefault()
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError(t('admin.invalidEmail'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.post('/auth/forgot-password/', { email: email.trim() })
      setNotice(t('admin.codeSent'))
      setStep('code')
    } catch (err) {
      fail(err, t('admin.requestError'))
    } finally {
      setBusy(false)
    }
  }

  const resendCode = async () => {
    setBusy(true)
    setError('')
    try {
      await api.post('/auth/forgot-password/', { email: email.trim() })
      setNotice(t('admin.codeSent'))
    } catch (err) {
      fail(err, t('admin.requestError'))
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const res = await api.post('/auth/verify-reset-code/', {
        email: email.trim(),
        code: code.trim(),
      })
      setResetToken(res.data.reset_token)
      setNotice('')
      setStep('password')
    } catch (err) {
      fail(err, t('admin.invalidCode'))
    } finally {
      setBusy(false)
    }
  }

  const reset = async (e) => {
    e.preventDefault()
    if (password.length < 8) {
      setError(t('admin.passwordTooShort'))
      return
    }
    if (password !== confirm) {
      setError(t('admin.passwordMismatch'))
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.post('/auth/reset-password/', {
        email: email.trim(),
        reset_token: resetToken,
        password,
        password_confirmation: confirm,
      })
      setStep('done')
    } catch (err) {
      fail(err, t('admin.requestError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-16">
      <div className="w-full max-w-md animate-fade-up">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-2xl shadow-amber-500/30 mb-4 animate-float">
            <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white text-2xl" />
          </div>
          <h1 className="text-2xl font-black text-white">{t('brand')}</h1>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl dark:bg-slate-900/60">
          <h2 className="text-xl font-black text-white">{t('admin.forgotTitle')}</h2>
          <p className="text-slate-400 text-sm mt-1 mb-6">{t('admin.forgotSubtitle')}</p>

          {notice && step !== 'done' && (
            <div className="rounded-xl bg-green-500/10 border border-green-500/30 px-4 py-3 text-sm text-green-400 mb-5">
              {notice}
            </div>
          )}
          {error && step !== 'done' && (
            <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400 mb-5">
              {error}
            </div>
          )}

          {step === 'email' && (
            <form onSubmit={sendCode} className="space-y-5" noValidate>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  {t('admin.emailLabel')}
                </label>
                <div className="relative">
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <FontAwesomeIcon icon={faEnvelope} />
                  </span>
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={`${inputClass} ps-10 text-left`}
                    placeholder="name@example.com"
                    autoComplete="email"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy} className={submitClass}>
                {busy ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                    {t('admin.sendingCode')}
                  </>
                ) : (
                  t('admin.sendCode')
                )}
              </button>
            </form>
          )}

          {step === 'code' && (
            <form onSubmit={verify} className="space-y-5" noValidate>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  {t('admin.codeLabel')}
                </label>
                <div className="relative">
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <FontAwesomeIcon icon={faKey} />
                  </span>
                  <input
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                    className={`${inputClass} ps-10 text-center text-2xl font-black tracking-[0.4em]`}
                    placeholder="••••••"
                    autoComplete="one-time-code"
                  />
                </div>
              </div>
              <button type="submit" disabled={busy || code.length !== 6} className={submitClass}>
                {busy ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                    {t('admin.verifying')}
                  </>
                ) : (
                  t('admin.verifyCode')
                )}
              </button>
              <div className="text-center">
                <button
                  type="button"
                  onClick={resendCode}
                  disabled={busy}
                  className="text-sm font-semibold text-amber-400 hover:text-amber-300 transition-colors disabled:opacity-60"
                >
                  {t('admin.resendCode')}
                </button>
              </div>
            </form>
          )}

          {step === 'password' && (
            <form onSubmit={reset} className="space-y-5" noValidate>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  {t('admin.newPassword')}
                </label>
                <div
                  className="relative"
                  onMouseEnter={() => setShowPassword(true)}
                  onMouseLeave={() => setShowPassword(false)}
                >
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <FontAwesomeIcon icon={faLock} />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${inputClass} ps-10 pe-10`}
                    placeholder="••••••••"
                    autoComplete="new-password"
                  />
                  <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                    <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
                  </span>
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                  {t('admin.confirmPassword')}
                </label>
                <div
                  className="relative"
                  onMouseEnter={() => setShowPassword(true)}
                  onMouseLeave={() => setShowPassword(false)}
                >
                  <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                    <FontAwesomeIcon icon={faLock} />
                  </span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    className={`${inputClass} ps-10 pe-10`}
                    placeholder="••••••••"
                    autoComplete="new-password"
                  />
                  <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
                    <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
                  </span>
                </div>
              </div>
              <button type="submit" disabled={busy} className={submitClass}>
                {busy ? (
                  <>
                    <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                    {t('admin.resetting')}
                  </>
                ) : (
                  t('admin.resetPassword')
                )}
              </button>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-5">
              <FontAwesomeIcon icon={faCircleCheck} className="text-5xl text-green-500" />
              <p className="text-slate-300 text-sm">{t('admin.resetDone')}</p>
              <Link to="/admin" className={submitClass}>
                {t('admin.backToLogin')}
              </Link>
            </div>
          )}

          {step !== 'done' && (
            <div className="mt-6 text-center">
              <Link to="/admin" className="text-sm font-semibold text-amber-400 hover:text-amber-300 transition-colors">
                {t('admin.backToLogin')}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
