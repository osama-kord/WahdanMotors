import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faUser,
  faEnvelope,
  faLock,
  faEye,
  faEyeSlash,
  faGear,
  faScrewdriverWrench,
  faArrowRight,
  faArrowLeft,
  faSpinner,
  faCheckCircle,
  faPhone,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'

export default function Register() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const navigate = useNavigate()
  const [form, setForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
    confirm: '',
  })
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [state, setState] = useState('idle')
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')

  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value })
    if (errors[k]) setErrors({ ...errors, [k]: '' })
  }

  const validate = () => {
    const errs = {}
    if (!form.username.trim()) errs.username = isAr ? 'اسم المستخدم مطلوب' : 'Username is required'
    if (!form.email.trim() || !/\S+@\S+\.\S+/.test(form.email)) errs.email = isAr ? 'ايميل غير صحيح' : 'Invalid email'
    if (!form.password || form.password.length < 8) errs.password = isAr ? 'كلمة المرور 8 أحرف على الأقل' : 'Password must be at least 8 characters'
    if (form.password !== form.confirm) errs.confirm = isAr ? 'كلمة المرور مش متطابقة' : 'Passwords do not match'
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!validate()) return
    setState('loading')
    setServerError('')
    try {
      await api.post('/auth/register/', {
        username: form.username,
        email: form.email,
        phone: form.phone,
        password: form.password,
      })
      setState('success')
      setTimeout(() => navigate('/admin'), 2500)
    } catch (err) {
      const data = err.response?.data
      if (data?.username) setErrors((p) => ({ ...p, username: Array.isArray(data.username) ? data.username[0] : data.username }))
      else if (data?.email) setErrors((p) => ({ ...p, email: Array.isArray(data.email) ? data.email[0] : data.email }))
      else setServerError(isAr ? 'حصلت مشكلة في إنشاء الحساب' : 'Failed to create account')
      setState('error')
    }
  }

  const inputClass =
    'w-full rounded-2xl border bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition-all focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900 dark:focus:ring-amber-900/30'
  const inputNormal = `${inputClass} border-slate-300 dark:border-slate-700`
  const inputError  = `${inputClass} border-red-400 dark:border-red-700`

  if (state === 'success') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4">
        <div className="text-center animate-fade-up">
          <div className="inline-flex h-20 w-20 items-center justify-center rounded-full bg-green-500/20 border-2 border-green-500 mb-5">
            <FontAwesomeIcon icon={faCheckCircle} className="text-green-400 text-4xl" />
          </div>
          <h2 className="text-2xl font-black text-white mb-2">
            {isAr ? 'تم إنشاء الحساب بنجاح! 🎉' : 'Account Created Successfully! 🎉'}
          </h2>
          <p className="text-slate-400">
            {isAr ? 'بيتم تحويلك لصفحة الدخول...' : 'Redirecting to login...'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-16 relative overflow-hidden">

      <FontAwesomeIcon icon={faGear} className="absolute -top-16 -right-16 text-[260px] text-amber-500/5 animate-spin-slow" />
      <FontAwesomeIcon icon={faGear} className="absolute -bottom-16 -left-16 text-[200px] text-amber-500/5 animate-spin-slow" style={{ animationDirection: 'reverse' }} />

      <div className="w-full max-w-md animate-fade-up">
        {/* header */}
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-2xl shadow-amber-500/30 mb-4 animate-float">
            <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white text-2xl" />
          </div>
          <h1 className="text-2xl font-black text-white">{t('brand')}</h1>
          <p className="text-slate-400 text-sm mt-1">
            {isAr ? 'إنشاء حساب جديد' : 'Create a New Account'}
          </p>
        </div>

        {/* card */}
        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl dark:bg-slate-900/60">
          <h2 className="text-xl font-black text-white mb-6">
            {isAr ? 'سجّل حسابك 🚀' : 'Create Your Account 🚀'}
          </h2>

          <form onSubmit={submit} className="space-y-4" noValidate>

            {/* username */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {isAr ? 'اسم المستخدم' : 'Username'}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400"><FontAwesomeIcon icon={faUser} /></span>
                <input
                  type="text"
                  value={form.username}
                  onChange={set('username')}
                  className={`${errors.username ? inputError : inputNormal} ps-10`}
                  placeholder={isAr ? 'اسم المستخدم' : 'Username'}
                  autoComplete="username"
                />
              </div>
              {errors.username && <p className="mt-1 text-xs text-red-400">{errors.username}</p>}
            </div>

            {/* email */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {isAr ? 'الإيميل' : 'Email'}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400"><FontAwesomeIcon icon={faEnvelope} /></span>
                <input
                  type="email"
                  value={form.email}
                  onChange={set('email')}
                  className={`${errors.email ? inputError : inputNormal} ps-10`}
                  placeholder="example@email.com"
                  autoComplete="email"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-red-400">{errors.email}</p>}
            </div>

            {/* phone */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {isAr ? 'رقم الموبايل (اختياري)' : 'Phone (optional)'}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400"><FontAwesomeIcon icon={faPhone} /></span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={set('phone')}
                  className={`${inputNormal} ps-10`}
                  placeholder="01xxxxxxxxx"
                  dir="ltr"
                />
              </div>
            </div>

            {/* password */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {isAr ? 'كلمة المرور' : 'Password'}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400"><FontAwesomeIcon icon={faLock} /></span>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  className={`${errors.password ? inputError : inputNormal} ps-10 pe-12`}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                <button type="button" onMouseEnter={() => setShowPass(true)} onMouseLeave={() => setShowPass(false)} className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400 transition-colors" tabIndex={-1}>
                  <FontAwesomeIcon icon={showPass ? faEyeSlash : faEye} />
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-red-400">{errors.password}</p>}
              {/* strength indicator */}
              {form.password && (
                <div className="mt-2 flex gap-1">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className={`h-1 flex-1 rounded-full transition-colors ${
                      form.password.length >= n * 2
                        ? form.password.length >= 8 ? 'bg-green-500' : 'bg-amber-500'
                        : 'bg-slate-700'
                    }`} />
                  ))}
                </div>
              )}
            </div>

            {/* confirm */}
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1.5">
                {isAr ? 'تأكيد كلمة المرور' : 'Confirm Password'}
              </label>
              <div className="relative">
                <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400"><FontAwesomeIcon icon={faLock} /></span>
                <input
                  type={showConfirm ? 'text' : 'password'}
                  value={form.confirm}
                  onChange={set('confirm')}
                  className={`${errors.confirm ? inputError : inputNormal} ps-10 pe-12`}
                  placeholder="••••••••"
                  autoComplete="new-password"
                />
                <button type="button" onMouseEnter={() => setShowConfirm(true)} onMouseLeave={() => setShowConfirm(false)} className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400 transition-colors" tabIndex={-1}>
                  <FontAwesomeIcon icon={showConfirm ? faEyeSlash : faEye} />
                </button>
              </div>
              {errors.confirm && <p className="mt-1 text-xs text-red-400">{errors.confirm}</p>}
            </div>

            {/* server error */}
            {serverError && (
              <div className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400 animate-fade-up">
                {serverError}
              </div>
            )}

            {/* submit */}
            <button
              type="submit"
              disabled={state === 'loading'}
              className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 py-3.5 text-base font-black text-white shadow-xl shadow-amber-500/30 transition-all hover:scale-[1.02] hover:shadow-amber-500/50 disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100 mt-2"
            >
              {state === 'loading' ? (
                <>
                  <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                  {isAr ? 'جاري الإنشاء...' : 'Creating...'}
                </>
              ) : (
                <>
                  {isAr ? 'إنشاء الحساب' : 'Create Account'}
                  <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
                </>
              )}
            </button>
          </form>

          {/* footer */}
          <div className="mt-6 text-center text-sm text-slate-400">
            {isAr ? 'عندك حساب بالفعل؟' : 'Already have an account?'}{' '}
            <Link to="/admin" className="font-bold text-amber-400 hover:text-amber-300 transition-colors">
              {isAr ? 'سجّل دخولك' : 'Sign in'}
            </Link>
          </div>
          <div className="mt-3 text-center">
            <Link to="/" className="text-xs text-slate-500 hover:text-slate-400 transition-colors">
              {isAr ? '← الرجوع للموقع' : '← Back to website'}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
