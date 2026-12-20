import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faKey,
  faLock,
  faEye,
  faEyeSlash,
  faUser,
  faEnvelope,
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
    byEmail: 'كود على الإيميل',
    byRecovery: 'عندي كود استعادة',
    emailLead: 'اكتب الإيميل أو اسم المستخدم، وهنبعت كود من 6 أرقام على إيميل الحساب.',
    login: 'الإيميل أو اسم المستخدم',
    sendCode: 'ابعت الكود',
    sendingCode: 'بنبعت الكود...',
    sentLead: 'لو الحساب موجود وعليه إيميل، الكود هيوصل خلال دقايق. بص في الـ Spam كمان. الكود صالح 10 دقايق.',
    emailCode: 'الكود اللي وصلك على الإيميل',
    resend: 'ابعت كود جديد',
    changeLogin: 'غيّر الإيميل أو اسم المستخدم',
    recoveryLead: 'اكتب اسم المستخدم وكود الاستعادة اللي حفظته من شاشة «حسابي»، وبعدين اختار كلمة مرور جديدة.',
    username: 'اسم المستخدم',
    code: 'كود الاستعادة',
    codeHint: 'الكود اللي حفظته من شاشة «حسابي». الشرطات والمسافات مش مهمة.',
    newPassword: 'كلمة المرور الجديدة',
    confirmPassword: 'تأكيد كلمة المرور الجديدة',
    submit: 'غيّر كلمة المرور',
    sending: 'بنغيّرها...',
    doneTitle: 'كلمة المرور اتغيرت',
    doneEmailLead: 'ادخل دلوقتي بكلمة المرور الجديدة.',
    doneLead: 'ادخل بكلمة المرور الجديدة، وخد الكود الجديد ده واحفظه بره البرنامج.',
    doneUsername: 'اسم المستخدم:',
    toLogin: 'الدخول للوحة التحكم',
    back: 'رجوع لتسجيل الدخول',
    noCode: 'مفيش كود استعادة معاك؟ استخدم «كود على الإيميل».',
    minLength: 'كلمة المرور {{n}} حروف على الأقل، ومش أرقام بس، ومش كلمة شائعة.',
    codeTitle: 'كود الاستعادة الجديد',
    codeCopy: 'انسخ الكود',
    codeCopied: 'اتنسخ ✓',
    codeWarning: 'ده آخر مرة الكود هيظهر فيها. الكود اللي استخدمته وقف خلاص.',
    generic: 'حصلت مشكلة، جرّب تاني',
    show: 'إظهار كلمة المرور',
  },
  en: {
    heading: 'Forgot your password',
    byEmail: 'Code by email',
    byRecovery: 'I have a recovery code',
    emailLead: 'Enter your email or username and we will send a 6-digit code to the account email.',
    login: 'Email or username',
    sendCode: 'Send the code',
    sendingCode: 'Sending the code...',
    sentLead: 'If the account exists and has an email, the code arrives within minutes. Check spam too. The code is valid for 10 minutes.',
    emailCode: 'The code from the email',
    resend: 'Send a new code',
    changeLogin: 'Use another email or username',
    recoveryLead: 'Enter your username and the recovery code you saved from My account, then pick a new password.',
    username: 'Username',
    code: 'Recovery code',
    codeHint: 'The code you saved from My account. Dashes and spaces do not matter.',
    newPassword: 'New password',
    confirmPassword: 'Confirm new password',
    submit: 'Change the password',
    sending: 'Changing it...',
    doneTitle: 'Password changed',
    doneEmailLead: 'Sign in with the new password now.',
    doneLead: 'Sign in with the new password, and keep this new code outside the app.',
    doneUsername: 'Username:',
    toLogin: 'Go to the dashboard',
    back: 'Back to sign in',
    noCode: 'No recovery code? Use "Code by email".',
    minLength: 'The password must be at least {{n}} characters, not all digits, and not a common word.',
    codeTitle: 'Your new recovery code',
    codeCopy: 'Copy the code',
    codeCopied: 'Copied ✓',
    codeWarning: 'This is the only time the code is shown. The code you just used stopped working.',
    generic: 'Something went wrong, try again',
    show: 'Show password',
  },
}

const inputClass =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

const labelClass = 'block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200'

function FieldErrors({ list }) {
  return list.map((text) => (
    <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
      {text}
    </p>
  ))
}

function IconInput({ id, icon, className = '', ...props }) {
  return (
    <div className="relative">
      <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
        <FontAwesomeIcon icon={icon} />
      </span>
      <input id={id} className={`${inputClass} ps-10 ${className}`} {...props} />
    </div>
  )
}

function NewPasswordFields({ form, set, errors, L, idPrefix }) {
  const [show, setShow] = useState(false)
  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-new`} className={labelClass}>{L.newPassword}</label>
        <div className="relative">
          <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
            <FontAwesomeIcon icon={faLock} />
          </span>
          <input id={`${idPrefix}-new`}
            type={show ? 'text' : 'password'}
            value={form.password}
            onChange={set('password')}
            className={`${inputClass} ps-10 pe-12`}
            autoComplete="new-password"
          />
          <button
            type="button"
            onClick={() => setShow(!show)}
            className="absolute end-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
            tabIndex={-1}
            aria-label={L.show}
          >
            <FontAwesomeIcon icon={show ? faEyeSlash : faEye} />
          </button>
        </div>
        <FieldErrors list={errors('password')} />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-confirm`} className={labelClass}>{L.confirmPassword}</label>
        <input id={`${idPrefix}-confirm`}
          type={show ? 'text' : 'password'}
          value={form.confirm_password}
          onChange={set('confirm_password')}
          className={inputClass}
          autoComplete="new-password"
        />
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400">{L.minLength.replace('{{n}}', '8')}</p>
    </>
  )
}

function SubmitButton({ loading, label, loadingLabel, isAr }) {
  return (
    <button
      type="submit"
      disabled={loading}
      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal-500 text-base font-bold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {loading ? (
        <>
          <FontAwesomeIcon icon={faSpinner} className="animate-spin" />
          {loadingLabel}
        </>
      ) : (
        <>
          {label}
          <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
        </>
      )}
    </button>
  )
}

export default function ForgotPassword() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const L = T[lang]

  const [method, setMethod] = useState('email') // email | recovery
  const [step, setStep] = useState('request') // email flow: request | code
  const [form, setForm] = useState({ login: '', username: '', code: '', password: '', confirm_password: '' })
  const [state, setState] = useState('idle') // idle | loading | done
  const [errors, setErrors] = useState({})
  const [result, setResult] = useState(null)

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  const failWith = (err) => {
    const data = err?.response?.data
    const status = err?.response?.status
    if (data?.errors) setErrors(data.errors)
    else if (status === 429) setErrors({ detail: [{ code: 'too_many_attempts' }] })
    else setErrors({ detail: [{ code: 'generic', message: data?.detail || L.generic }] })
    setState('idle')
  }

  const switchMethod = (next) => {
    setMethod(next)
    setStep('request')
    setErrors({})
    setForm((f) => ({ ...f, code: '', password: '', confirm_password: '' }))
  }

  const sendCode = async (e) => {
    e?.preventDefault()
    setState('loading')
    setErrors({})
    try {
      await api.post('/auth/forgot-password/', { login: form.login, lang })
      setForm((f) => ({ ...f, code: '' }))
      setStep('code')
      setState('idle')
    } catch (err) {
      failWith(err)
    }
  }

  const resetByEmail = async (e) => {
    e.preventDefault()
    setState('loading')
    setErrors({})
    try {
      const { data: verified } = await api.post('/auth/verify-reset-code/', { login: form.login, code: form.code, lang })
      const { data } = await api.post('/auth/reset-password/', {
        login: form.login,
        reset_token: verified.reset_token,
        password: form.password,
        confirm_password: form.confirm_password,
        lang,
      })
      setResult({ username: data.username })
      setState('done')
    } catch (err) {
      failWith(err)
    }
  }

  const resetByRecovery = async (e) => {
    e.preventDefault()
    setState('loading')
    setErrors({})
    try {
      const { data } = await api.post('/auth/recovery/reset/', {
        username: form.username,
        code: form.code,
        password: form.password,
        confirm_password: form.confirm_password,
        lang,
      })
      setResult(data)
      setState('done')
    } catch (err) {
      failWith(err)
    }
  }

  const fieldError = (key) => (errors[key] || []).map((item) => errorText(item, lang))
  const general = fieldError('detail')

  const tabClass = (active) =>
    `flex-1 min-h-10 rounded-md px-3 text-sm font-bold transition-colors ${
      active
        ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-700 dark:text-white'
        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
    }`

  const generalBox = general.map((text) => (
    <div key={text} role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
      {text}
    </div>
  ))

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/" aria-label={isAr ? 'وهدان موتورز' : 'Wahdan Motors'}><BrandLogo size="lg" /></Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="mb-4 text-2xl font-extrabold text-slate-950 dark:text-white">{L.heading}</h1>

          {state === 'done' ? (
            <div className="grid gap-4">
              <h2 className="text-xl font-extrabold text-slate-950 dark:text-white">{L.doneTitle}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">{result?.code ? L.doneLead : L.doneEmailLead}</p>
              {result?.username && (
                <p className="text-sm text-slate-700 dark:text-slate-200">
                  {L.doneUsername} <b dir="ltr">{result.username}</b>
                </p>
              )}
              {result?.code && (
                <RecoveryCodeBox
                  code={result.code}
                  L={{ title: L.codeTitle, copy: L.codeCopy, copied: L.codeCopied, warning: L.codeWarning }}
                />
              )}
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
              <div role="tablist" className="mb-5 flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
                <button type="button" role="tab" aria-selected={method === 'email'} className={tabClass(method === 'email')} onClick={() => switchMethod('email')}>
                  {L.byEmail}
                </button>
                <button type="button" role="tab" aria-selected={method === 'recovery'} className={tabClass(method === 'recovery')} onClick={() => switchMethod('recovery')}>
                  {L.byRecovery}
                </button>
              </div>

              {method === 'email' && step === 'request' && (
                <>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{L.emailLead}</p>
                  <form onSubmit={sendCode} className="mt-5 space-y-5" noValidate>
                    <div>
                      <label htmlFor="fp-login" className={labelClass}>{L.login}</label>
                      <IconInput id="fp-login" icon={faEnvelope} type="text" value={form.login} onChange={set('login')} autoComplete="email" dir="ltr" />
                      <FieldErrors list={fieldError('login')} />
                    </div>
                    {generalBox}
                    <SubmitButton loading={state === 'loading'} label={L.sendCode} loadingLabel={L.sendingCode} isAr={isAr} />
                  </form>
                </>
              )}

              {method === 'email' && step === 'code' && (
                <>
                  <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{L.sentLead}</p>
                  <form onSubmit={resetByEmail} className="mt-5 space-y-5" noValidate>
                    <div>
                      <label htmlFor="fp-email-code" className={labelClass}>{L.emailCode}</label>
                      <IconInput
                        id="fp-email-code"
                        icon={faKey}
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={form.code}
                        onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.replace(/\D/g, '') }))}
                        className="font-mono tracking-[0.4em]"
                        autoComplete="one-time-code"
                        dir="ltr"
                      />
                      <FieldErrors list={fieldError('code')} />
                    </div>

                    <NewPasswordFields form={form} set={set} errors={fieldError} L={L} idPrefix="fp-email" />
                    {generalBox}
                    <SubmitButton loading={state === 'loading'} label={L.submit} loadingLabel={L.sending} isAr={isAr} />
                  </form>
                  <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
                    <button type="button" onClick={sendCode} disabled={state === 'loading'} className="font-semibold text-plate-700 hover:underline disabled:opacity-60 dark:text-band">
                      {L.resend}
                    </button>
                    <button type="button" onClick={() => switchMethod('email')} className="font-semibold text-slate-500 hover:underline dark:text-slate-400">
                      {L.changeLogin}
                    </button>
                  </div>
                </>
              )}

              {method === 'recovery' && (
                <>
                  <p className="text-sm text-slate-600 dark:text-slate-300">{L.recoveryLead}</p>
                  <form onSubmit={resetByRecovery} className="mt-5 space-y-5" noValidate>
                    <div>
                      <label htmlFor="fp-username" className={labelClass}>{L.username}</label>
                      <IconInput id="fp-username" icon={faUser} type="text" value={form.username} onChange={set('username')} autoComplete="username" dir="ltr" />
                      <FieldErrors list={fieldError('username')} />
                    </div>

                    <div>
                      <label htmlFor="fp-code" className={labelClass}>{L.code}</label>
                      <IconInput id="fp-code" icon={faKey} type="text" value={form.code} onChange={set('code')} className="font-mono tracking-wider" autoComplete="off" dir="ltr" />
                      <FieldErrors list={fieldError('code')} />
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.codeHint}</p>
                    </div>

                    <NewPasswordFields form={form} set={set} errors={fieldError} L={L} idPrefix="fp-rec" />
                    {generalBox}
                    <SubmitButton loading={state === 'loading'} label={L.submit} loadingLabel={L.sending} isAr={isAr} />
                  </form>
                  <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">{L.noCode}</p>
                </>
              )}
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
