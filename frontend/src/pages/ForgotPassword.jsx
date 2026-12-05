import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faKey,
  faLock,
  faEye,
  faEyeSlash,
  faUser,
  faArrowRight,
  faArrowLeft,
  faSpinner,
  faGear,
  faScrewdriverWrench,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import { errorText } from '../utils/passwordErrors'

const T = {
  ar: {
    heading: 'نسيت كلمة المرور',
    lead: 'اكتب اسم المستخدم وكود الاستعادة اللي حفظته، وبعدين اختار كلمة مرور جديدة. مفيش إيميل في الطريق.',
    username: 'اسم المستخدم',
    code: 'كود الاستعادة',
    codeHint: 'الكود اللي ظهرلك لما غيّرت كلمة المرور. الشرطات والمسافات مش مهمة.',
    newPassword: 'كلمة المرور الجديدة',
    confirmPassword: 'تأكيد كلمة المرور الجديدة',
    submit: 'غيّر كلمة المرور',
    sending: 'بنغيّرها...',
    doneTitle: 'كلمة المرور اتغيرت',
    doneLead: 'ادخل بكلمة المرور الجديدة، وخد الكود الجديد ده واحفظه بره البرنامج.',
    toLogin: 'الدخول للوحة التحكم',
    back: 'رجوع لتسجيل الدخول',
    noCode: 'مفيش كود معاك؟ لازم تدخل بحسابك من شاشة «حسابي» وتعمل كود جديد.',
    minLength: 'كلمة المرور {{n}} حروف على الأقل، ومش أرقام بس، ومش كلمة شائعة.',
    codeTitle: 'كود الاستعادة الجديد',
    codeCopy: 'انسخ الكود',
    codeCopied: 'اتنسخ ✓',
    codeWarning: 'ده آخر مرة الكود هيظهر فيها. الكود اللي استخدمته وقف خلاص.',
    generic: 'حصلت مشكلة، جرّب تاني',
  },
  en: {
    heading: 'Forgot your password',
    lead: 'Enter your username and the recovery code you saved, then pick a new password. No email involved.',
    username: 'Username',
    code: 'Recovery code',
    codeHint: 'The code you were shown when you changed your password. Dashes and spaces do not matter.',
    newPassword: 'New password',
    confirmPassword: 'Confirm new password',
    submit: 'Change the password',
    sending: 'Changing it...',
    doneTitle: 'Password changed',
    doneLead: 'Sign in with the new password, and keep this new code outside the app.',
    toLogin: 'Go to the dashboard',
    back: 'Back to sign in',
    noCode: 'No code? Sign in with your account, open My account and create one.',
    minLength: 'The password must be at least {{n}} characters, not all digits, and not a common word.',
    codeTitle: 'Your new recovery code',
    codeCopy: 'Copy the code',
    codeCopied: 'Copied ✓',
    codeWarning: 'This is the only time the code is shown. The code you just used stopped working.',
    generic: 'Something went wrong, try again',
  },
}

const inputClass =
  'w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-3.5 text-slate-900 outline-none transition-all focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white dark:focus:bg-slate-900 dark:focus:ring-amber-900/30'

export default function ForgotPassword() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const L = T[lang]
  const [form, setForm] = useState({ username: '', code: '', password: '', confirm_password: '' })
  const [showPass, setShowPass] = useState(false)
  const [state, setState] = useState('idle') // idle | loading | done
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setState('loading')
    setErrors({})
    try {
      const { data } = await api.post('/auth/recovery/reset/', { ...form, lang })
      setResult(data)
      setState('done')
    } catch (err) {
      const data = err?.response?.data
      setErrors(data?.errors || { detail: [{ code: 'generic', message: data?.detail || L.generic }] })
      setState('idle')
    }
  }

  const fieldError = (key) => (errors[key] || []).map((item) => errorText(item, lang))
  const general = fieldError('detail')

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 px-4 py-16 relative overflow-hidden">
      <FontAwesomeIcon icon={faGear} className="absolute -top-16 -right-16 text-[260px] text-amber-500/5 animate-spin-slow" />
      <FontAwesomeIcon icon={faGear} className="absolute -bottom-16 -left-16 text-[200px] text-amber-500/5 animate-spin-slow" style={{ animationDirection: 'reverse' }} />

      <div className="w-full max-w-md animate-fade-up">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center h-16 w-16 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 shadow-2xl shadow-orange-700/30 mb-4 animate-float">
            <FontAwesomeIcon icon={faScrewdriverWrench} className="text-white text-2xl" />
          </div>
          <h1 className="text-2xl font-black text-white">{isAr ? 'وهدان موتورز' : 'Wahdan Motors'}</h1>
          <p className="text-slate-400 text-sm mt-1">{L.heading}</p>
        </div>

        <div className="rounded-3xl border border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl dark:bg-slate-900/60">
          {state === 'done' ? (
            <div className="grid gap-4">
              <h2 className="text-xl font-black text-white">{L.doneTitle}</h2>
              <p className="text-sm text-slate-300">{L.doneLead}</p>
              <RecoveryCodeBox
                code={result.code}
                L={{ title: L.codeTitle, copy: L.codeCopy, copied: L.codeCopied, warning: L.codeWarning }}
              />
              <Link
                to="/admin"
                className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-700 to-orange-800 py-3.5 text-base font-black text-white shadow-xl shadow-orange-700/30 transition-all hover:scale-[1.02]"
              >
                {L.toLogin}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-300">{L.lead}</p>
              <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">{L.username}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faUser} />
                    </span>
                    <input
                      type="text"
                      value={form.username}
                      onChange={set('username')}
                      className={`${inputClass} ps-10`}
                      autoComplete="username"
                      dir="ltr"
                    />
                  </div>
                  {fieldError('username').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-400">
                      {text}
                    </p>
                  ))}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">{L.code}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faKey} />
                    </span>
                    <input
                      type="text"
                      value={form.code}
                      onChange={set('code')}
                      className={`${inputClass} ps-10 font-mono tracking-wider`}
                      autoComplete="off"
                      dir="ltr"
                    />
                  </div>
                  {fieldError('code').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-400">
                      {text}
                    </p>
                  ))}
                  <p className="mt-1 text-xs text-slate-400">{L.codeHint}</p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">{L.newPassword}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faLock} />
                    </span>
                    <input
                      type={showPass ? 'text' : 'password'}
                      value={form.password}
                      onChange={set('password')}
                      className={`${inputClass} ps-10 pe-12`}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-amber-400 transition-colors"
                      tabIndex={-1}
                      aria-label={L.newPassword}
                    >
                      <FontAwesomeIcon icon={showPass ? faEyeSlash : faEye} />
                    </button>
                  </div>
                  {fieldError('password').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-400">
                      {text}
                    </p>
                  ))}
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1.5">{L.confirmPassword}</label>
                  <input
                    type={showPass ? 'text' : 'password'}
                    value={form.confirm_password}
                    onChange={set('confirm_password')}
                    className={inputClass}
                    autoComplete="new-password"
                  />
                </div>

                <p className="text-xs text-slate-400">{L.minLength.replace('{{n}}', '8')}</p>

                {general.map((text) => (
                  <div key={text} className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-400">
                    {text}
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={state === 'loading'}
                  className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-700 to-orange-800 py-3.5 text-base font-black text-white shadow-xl shadow-orange-700/30 transition-all hover:scale-[1.02] hover:shadow-orange-700/50 disabled:opacity-60 disabled:cursor-not-allowed disabled:scale-100"
                >
                  {state === 'loading' ? (
                    <>
                      <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
                      {L.sending}
                    </>
                  ) : (
                    <>
                      {L.submit}
                      <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
                    </>
                  )}
                </button>
              </form>

              <p className="mt-4 text-xs text-slate-400">{L.noCode}</p>
            </>
          )}

          <div className="mt-3 text-center">
            <Link to="/admin" className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-400 transition-colors">
              {isAr ? '← ' : '← '}
              {L.back}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
