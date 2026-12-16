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
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import BrandLogo from '../components/BrandLogo'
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
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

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
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/" aria-label={isAr ? 'وهدان موتورز' : 'Wahdan Motors'}><BrandLogo size="lg" /></Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="mb-2 text-2xl font-extrabold text-slate-950 dark:text-white">{L.heading}</h1>
          {state === 'done' ? (
            <div className="grid gap-4">
              <h2 className="text-xl font-extrabold text-slate-950 dark:text-white">{L.doneTitle}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{L.doneLead}</p>
              <RecoveryCodeBox
                code={result.code}
                L={{ title: L.codeTitle, copy: L.codeCopy, copied: L.codeCopied, warning: L.codeWarning }}
              />
              <Link
                to="/admin"
                className="flex min-h-12 items-center justify-center gap-2 rounded-lg bg-signal-500 text-base font-bold text-white transition-colors hover:bg-signal-600"
              >
                {L.toLogin}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-300">{L.lead}</p>
              <form onSubmit={submit} className="mt-5 space-y-5" noValidate>
                <div>
                  <label htmlFor="fp-username" className="block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">{L.username}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faUser} />
                    </span>
                    <input id="fp-username"
                      type="text"
                      value={form.username}
                      onChange={set('username')}
                      className={`${inputClass} ps-10`}
                      autoComplete="username"
                      dir="ltr"
                    />
                  </div>
                  {fieldError('username').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                      {text}
                    </p>
                  ))}
                </div>

                <div>
                  <label htmlFor="fp-code" className="block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">{L.code}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faKey} />
                    </span>
                    <input id="fp-code"
                      type="text"
                      value={form.code}
                      onChange={set('code')}
                      className={`${inputClass} ps-10 font-mono tracking-wider`}
                      autoComplete="off"
                      dir="ltr"
                    />
                  </div>
                  {fieldError('code').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                      {text}
                    </p>
                  ))}
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.codeHint}</p>
                </div>

                <div>
                  <label htmlFor="fp-new" className="block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">{L.newPassword}</label>
                  <div className="relative">
                    <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
                      <FontAwesomeIcon icon={faLock} />
                    </span>
                    <input id="fp-new"
                      type={showPass ? 'text' : 'password'}
                      value={form.password}
                      onChange={set('password')}
                      className={`${inputClass} ps-10 pe-12`}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(!showPass)}
                      className="absolute end-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
                      tabIndex={-1}
                      aria-label={L.newPassword}
                    >
                      <FontAwesomeIcon icon={showPass ? faEyeSlash : faEye} />
                    </button>
                  </div>
                  {fieldError('password').map((text) => (
                    <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                      {text}
                    </p>
                  ))}
                </div>

                <div>
                  <label htmlFor="fp-confirm" className="block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200">{L.confirmPassword}</label>
                  <input id="fp-confirm"
                    type={showPass ? 'text' : 'password'}
                    value={form.confirm_password}
                    onChange={set('confirm_password')}
                    className={inputClass}
                    autoComplete="new-password"
                  />
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">{L.minLength.replace('{{n}}', '8')}</p>

                {general.map((text) => (
                  <div key={text} role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
                    {text}
                  </div>
                ))}

                <button
                  type="submit"
                  disabled={state === 'loading'}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal-500 text-base font-bold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60"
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

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{L.noCode}</p>
            </>
          )}

          <div className="mt-3 text-center">
            <Link to="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-plate-700 hover:underline dark:text-band">
              {L.back}
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
