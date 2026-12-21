import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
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
  faCircleCheck,
  faCircle,
} from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import BrandLogo from '../components/BrandLogo'
import { errorText } from '../utils/passwordErrors'

// استرجاع كلمة المرور بنفس فكرة فيسبوك:
// لاقي حسابك ← تأكيد الحساب والإيميل المخفي ← الكود (6 خانات) ← كلمة مرور جديدة ← دخول على طول.

const RESEND_SECONDS = 60
const MIN_LENGTH = 8

const T = {
  ar: {
    findTitle: 'لاقي حسابك',
    findLead: 'اكتب الإيميل أو اسم المستخدم علشان ندوّر على حسابك.',
    login: 'الإيميل أو اسم المستخدم',
    find: 'بحث',
    finding: 'بندوّر...',
    confirmTitle: 'نبعتلك كود؟',
    confirmLead: 'هنبعت كود من 6 أرقام على الإيميل ده:',
    sendCode: 'ابعت الكود',
    sendingCode: 'بنبعت الكود...',
    notYou: 'مش انت؟',
    codeTitle: 'اكتب الكود',
    codeLead: 'بعتنا كود من 6 أرقام على {{email}}. الكود صالح 10 دقايق.',
    codeLabel: 'الكود',
    verify: 'تأكيد',
    verifying: 'بنتأكد...',
    resend: 'ابعت كود جديد',
    resendIn: 'تقدر تطلب كود جديد بعد {{t}}',
    resent: 'بعتنا كود جديد.',
    noEmail: 'مش لاقي الإيميل؟ بص في الـ Spam أو الـ Promotions.',
    passwordTitle: 'اختار كلمة مرور جديدة',
    passwordLead: 'الكود صح ✓ اكتب كلمة المرور الجديدة مرتين.',
    newPassword: 'كلمة المرور الجديدة',
    confirmPassword: 'تأكيد كلمة المرور',
    ruleLength: '{{n}} حروف على الأقل',
    ruleNotDigits: 'مش أرقام بس',
    ruleMatch: 'الخانتين زي بعض',
    save: 'حفظ ودخول',
    saving: 'بنحفظ...',
    doneTitle: 'كلمة المرور اتغيرت',
    doneLead: 'دخلناك على حسابك. بنوديك لوحة التحكم دلوقتي...',
    toDashboard: 'روح للوحة التحكم',
    useRecovery: 'عندي كود استعادة بدل الإيميل',
    backToEmail: 'رجوع للاسترجاع بالإيميل',
    back: 'رجوع لتسجيل الدخول',
    show: 'إظهار كلمة المرور',
    hide: 'إخفاء كلمة المرور',
    generic: 'حصلت مشكلة، جرّب تاني',
    recoveryTitle: 'الاسترجاع بكود الاستعادة',
    recoveryLead: 'اكتب اسم المستخدم وكود الاستعادة اللي حفظته من شاشة «حسابي»، وبعدين اختار كلمة مرور جديدة.',
    username: 'اسم المستخدم',
    recoveryCode: 'كود الاستعادة',
    recoveryHint: 'الشرطات والمسافات مش مهمة.',
    recoveryDoneLead: 'ادخل بكلمة المرور الجديدة، وخد الكود الجديد ده واحفظه بره البرنامج.',
    toLogin: 'الدخول للوحة التحكم',
    newCodeTitle: 'كود الاستعادة الجديد',
    newCodeCopy: 'انسخ الكود',
    newCodeCopied: 'اتنسخ ✓',
    newCodeWarning: 'ده آخر مرة الكود هيظهر فيها. الكود اللي استخدمته وقف خلاص.',
    change: 'تغيير كلمة المرور',
    changing: 'بنغيّرها...',
  },
  en: {
    findTitle: 'Find your account',
    findLead: 'Enter your email or username to search for your account.',
    login: 'Email or username',
    find: 'Search',
    finding: 'Searching...',
    confirmTitle: 'Send you a code?',
    confirmLead: 'We will send a 6-digit code to this email:',
    sendCode: 'Send the code',
    sendingCode: 'Sending the code...',
    notYou: 'Not you?',
    codeTitle: 'Enter the code',
    codeLead: 'We sent a 6-digit code to {{email}}. It is valid for 10 minutes.',
    codeLabel: 'Code',
    verify: 'Continue',
    verifying: 'Checking...',
    resend: 'Send a new code',
    resendIn: 'You can ask for a new code in {{t}}',
    resent: 'We sent a new code.',
    noEmail: 'No email? Check spam or promotions.',
    passwordTitle: 'Choose a new password',
    passwordLead: 'The code is right ✓ Type your new password twice.',
    newPassword: 'New password',
    confirmPassword: 'Confirm password',
    ruleLength: 'At least {{n}} characters',
    ruleNotDigits: 'Not only digits',
    ruleMatch: 'Both fields match',
    save: 'Save and sign in',
    saving: 'Saving...',
    doneTitle: 'Password changed',
    doneLead: 'You are signed in. Taking you to the dashboard...',
    toDashboard: 'Go to the dashboard',
    useRecovery: 'I have a recovery code instead',
    backToEmail: 'Back to reset by email',
    back: 'Back to sign in',
    show: 'Show password',
    hide: 'Hide password',
    generic: 'Something went wrong, try again',
    recoveryTitle: 'Reset with a recovery code',
    recoveryLead: 'Enter your username and the recovery code you saved from My account, then pick a new password.',
    username: 'Username',
    recoveryCode: 'Recovery code',
    recoveryHint: 'Dashes and spaces do not matter.',
    recoveryDoneLead: 'Sign in with the new password, and keep this new code outside the app.',
    toLogin: 'Go to the dashboard',
    newCodeTitle: 'Your new recovery code',
    newCodeCopy: 'Copy the code',
    newCodeCopied: 'Copied ✓',
    newCodeWarning: 'This is the only time the code is shown. The code you just used stopped working.',
    change: 'Change the password',
    changing: 'Changing it...',
  },
}

const inputClass =
  'min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'

const labelClass = 'block mb-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200'

const primaryClass =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal-500 text-base font-bold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60'

const secondaryClass =
  'flex min-h-12 w-full items-center justify-center rounded-lg border border-slate-300 text-base font-bold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'

function FieldErrors({ list }) {
  return list.map((text) => (
    <p key={text} className="mt-1.5 text-sm text-red-700 dark:text-red-400">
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

function PrimaryButton({ loading, label, loadingLabel, isAr, type = 'submit', onClick, disabled }) {
  return (
    <button type={type} onClick={onClick} disabled={loading || disabled} className={primaryClass}>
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

// 6 خانات للكود: بتنقل لوحدها، والـ Backspace بيرجع، واللزق بيتوزع على الخانات
function CodeBoxes({ value, onChange, onComplete, disabled, label }) {
  const refs = useRef([])
  // الخانة الفاضية بتتخزن مسافة علشان باقي الأرقام ماتتزحلقش من مكانها
  const digits = Array.from({ length: 6 }, (_, i) => (value[i] && value[i] !== ' ' ? value[i] : ''))
  const emit = (next) => {
    const stored = next.map((d) => d || ' ').join('').trimEnd()
    onChange(stored)
    if (/^\d{6}$/.test(stored)) onComplete?.(stored)
  }

  const setAt = (index, digit) => {
    const next = digits.slice()
    next[index] = digit
    emit(next)
  }

  const handleChange = (index) => (e) => {
    const typed = e.target.value.replace(/\D/g, '')
    if (!typed) return setAt(index, '')
    if (typed.length > 1) return spread(typed, index)
    setAt(index, typed)
    if (index < 5) refs.current[index + 1]?.focus()
  }

  const spread = (text, start = 0) => {
    const clean = text.replace(/\D/g, '').slice(0, 6 - start)
    if (!clean) return
    const next = digits.slice()
    clean.split('').forEach((d, i) => { next[start + i] = d })
    refs.current[Math.min(start + clean.length, 5)]?.focus()
    emit(next)
  }

  const handleKeyDown = (index) => (e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      e.preventDefault()
      setAt(index - 1, '')
      refs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      refs.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      refs.current[index + 1]?.focus()
    }
  }

  return (
    <div dir="ltr" role="group" aria-label={label} className="flex justify-between gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el }}
          id={i === 0 ? 'fp-code-0' : undefined}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={6}
          value={d}
          disabled={disabled}
          aria-label={`${label} ${i + 1}`}
          onChange={handleChange(i)}
          onKeyDown={handleKeyDown(i)}
          onPaste={(e) => { e.preventDefault(); spread(e.clipboardData.getData('text'), i) }}
          onFocus={(e) => e.target.select()}
          className="h-14 w-full min-w-0 rounded-lg border border-slate-300 bg-white text-center font-mono text-2xl font-bold text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900"
        />
      ))}
    </div>
  )
}

function PasswordInput({ id, value, onChange, show, onToggle, L, autoFocus }) {
  return (
    <div className="relative">
      <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-slate-400">
        <FontAwesomeIcon icon={faLock} />
      </span>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        className={`${inputClass} ps-10 pe-12`}
        autoComplete="new-password"
        autoFocus={autoFocus}
      />
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="absolute end-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:text-slate-700 dark:hover:text-slate-200"
          tabIndex={-1}
          aria-label={show ? L.hide : L.show}
        >
          <FontAwesomeIcon icon={show ? faEyeSlash : faEye} />
        </button>
      )}
    </div>
  )
}

function Rule({ ok, text }) {
  return (
    <li className={`flex items-center gap-2 text-sm ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
      <FontAwesomeIcon icon={ok ? faCircleCheck : faCircle} className={ok ? '' : 'text-[0.45rem]'} fixedWidth />
      {text}
    </li>
  )
}

const formatSeconds = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function ForgotPassword() {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const L = T[lang]

  // find | confirm | code | password | done | recovery | recoveryDone
  const [step, setStep] = useState('find')
  const [login, setLogin] = useState('')
  const [account, setAccount] = useState(null) // { username, masked_email }
  const [code, setCode] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [pw, setPw] = useState({ password: '', confirm_password: '' })
  const [showPw, setShowPw] = useState(false)
  const [rec, setRec] = useState({ username: '', code: '' })
  const [recoveryResult, setRecoveryResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [cooldown, setCooldown] = useState(0)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  useEffect(() => {
    if (step !== 'done') return undefined
    const t = setTimeout(() => navigate('/admin'), 1800)
    return () => clearTimeout(t)
  }, [step, navigate])

  const go = (next) => {
    setErrors({})
    setNotice('')
    setStep(next)
  }

  const fail = (err) => {
    const data = err?.response?.data
    const status = err?.response?.status
    if (data?.errors) setErrors(data.errors)
    else if (status === 429) setErrors({ detail: [{ code: 'too_many_attempts' }] })
    else setErrors({ detail: [{ code: 'generic', message: data?.detail || L.generic }] })
  }

  const run = async (fn) => {
    setLoading(true)
    setErrors({})
    try {
      await fn()
    } catch (err) {
      fail(err)
      return err
    } finally {
      setLoading(false)
    }
    return null
  }

  const findAccount = (e) => {
    e.preventDefault()
    run(async () => {
      const { data } = await api.post('/auth/find-account/', { login, lang })
      setAccount(data)
      go('confirm')
    })
  }

  const sendCode = async () => {
    const err = await run(async () => {
      await api.post('/auth/forgot-password/', { login, lang })
      setCode('')
      setCooldown(RESEND_SECONDS)
    })
    return !err
  }

  const confirmAndSend = async () => {
    if (await sendCode()) go('code')
  }

  const resend = async () => {
    if (cooldown > 0) return
    if (await sendCode()) setNotice(L.resent)
  }

  const verify = (value = code) => {
    if (loading || !/^\d{6}$/.test(value)) return
    run(async () => {
      const { data } = await api.post('/auth/verify-reset-code/', { login, code: value, lang })
      setResetToken(data.reset_token)
      setPw({ password: '', confirm_password: '' })
      go('password')
    }).then((err) => {
      if (err) setCode('')
    })
  }

  const rules = {
    length: pw.password.length >= MIN_LENGTH,
    notDigits: pw.password !== '' && !/^\d+$/.test(pw.password),
    match: pw.password !== '' && pw.password === pw.confirm_password,
  }
  const rulesOk = rules.length && rules.notDigits && rules.match

  const savePassword = (e) => {
    e.preventDefault()
    if (!rulesOk) return
    run(async () => {
      await api.post('/auth/reset-password/', { login, reset_token: resetToken, ...pw, lang })
      window.dispatchEvent(new Event('auth-change'))
      go('done')
    }).then((err) => {
      const code0 = err?.response?.data?.errors?.detail?.[0]?.code
      if (code0 === 'reset_session_expired') {
        setResetToken('')
        setStep('find')
      }
    })
  }

  const resetByRecovery = (e) => {
    e.preventDefault()
    run(async () => {
      const { data } = await api.post('/auth/recovery/reset/', { ...rec, ...pw, lang })
      setRecoveryResult(data)
      go('recoveryDone')
    })
  }

  const fieldError = (key) => (errors[key] || []).map((item) => errorText(item, lang))
  const generalBox = fieldError('detail').map((text) => (
    <div key={text} role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
      {text}
    </div>
  ))

  const title = {
    find: L.findTitle,
    confirm: L.confirmTitle,
    code: L.codeTitle,
    password: L.passwordTitle,
    done: L.doneTitle,
    recovery: L.recoveryTitle,
    recoveryDone: L.doneTitle,
  }[step]

  const initial = (account?.username || '?').slice(0, 1).toUpperCase()

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-16 dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Link to="/" aria-label={isAr ? 'وهدان موتورز' : 'Wahdan Motors'}><BrandLogo size="lg" /></Link>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-extrabold text-slate-950 dark:text-white">{title}</h1>

          {step === 'find' && (
            <>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{L.findLead}</p>
              <form onSubmit={findAccount} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="fp-login" className={labelClass}>{L.login}</label>
                  <IconInput id="fp-login" icon={faEnvelope} type="text" value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoFocus dir="ltr" />
                  <FieldErrors list={fieldError('login')} />
                </div>
                {generalBox}
                <PrimaryButton loading={loading} disabled={!login.trim()} label={L.find} loadingLabel={L.finding} isAr={isAr} />
              </form>
              <div className="mt-4 text-center">
                <button type="button" onClick={() => go('recovery')} className="text-sm font-semibold text-slate-500 hover:underline dark:text-slate-400">
                  {L.useRecovery}
                </button>
              </div>
            </>
          )}

          {step === 'confirm' && account && (
            <div className="mt-5 space-y-4">
              <div className="flex items-center gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-signal-500 text-xl font-extrabold text-white" aria-hidden="true">
                  {initial}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-lg font-extrabold text-slate-950 dark:text-white" dir="ltr">{account.username}</p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">{L.confirmLead}</p>
                  <p className="truncate font-semibold text-slate-800 dark:text-slate-200" dir="ltr">{account.masked_email}</p>
                </div>
              </div>
              {generalBox}
              <PrimaryButton type="button" onClick={confirmAndSend} loading={loading} label={L.sendCode} loadingLabel={L.sendingCode} isAr={isAr} />
              <button type="button" onClick={() => { setAccount(null); go('find') }} className={secondaryClass}>
                {L.notYou}
              </button>
            </div>
          )}

          {step === 'code' && (
            <>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                {L.codeLead.split('{{email}}')[0]}
                <b dir="ltr" className="text-slate-900 dark:text-white">{account?.masked_email}</b>
                {L.codeLead.split('{{email}}')[1]}
              </p>
              <form onSubmit={(e) => { e.preventDefault(); verify() }} className="mt-5 space-y-4" noValidate>
                <CodeBoxes value={code} onChange={(v) => { setCode(v); setErrors({}) }} onComplete={verify} disabled={loading} label={L.codeLabel} />
                <FieldErrors list={fieldError('code')} />
                {notice && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{notice}</p>}
                {generalBox}
                <PrimaryButton loading={loading} disabled={!/^\d{6}$/.test(code)} label={L.verify} loadingLabel={L.verifying} isAr={isAr} />
              </form>
              <div className="mt-4 space-y-2 text-center text-sm">
                {cooldown > 0 ? (
                  <p className="text-slate-500 dark:text-slate-400">{L.resendIn.replace('{{t}}', formatSeconds(cooldown))}</p>
                ) : (
                  <button type="button" onClick={resend} disabled={loading} className="font-semibold text-plate-700 hover:underline disabled:opacity-60 dark:text-band">
                    {L.resend}
                  </button>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">{L.noEmail}</p>
              </div>
            </>
          )}

          {step === 'password' && (
            <>
              <p className="mt-2 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">{L.passwordLead}</p>
              <form onSubmit={savePassword} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="fp-new" className={labelClass}>{L.newPassword}</label>
                  <PasswordInput id="fp-new" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} show={showPw} onToggle={() => setShowPw(!showPw)} L={L} autoFocus />
                  <FieldErrors list={fieldError('password')} />
                </div>
                <div>
                  <label htmlFor="fp-confirm" className={labelClass}>{L.confirmPassword}</label>
                  <PasswordInput id="fp-confirm" value={pw.confirm_password} onChange={(e) => setPw((p) => ({ ...p, confirm_password: e.target.value }))} show={showPw} L={L} />
                </div>
                <ul className="space-y-1">
                  <Rule ok={rules.length} text={L.ruleLength.replace('{{n}}', String(MIN_LENGTH))} />
                  <Rule ok={rules.notDigits} text={L.ruleNotDigits} />
                  <Rule ok={rules.match} text={L.ruleMatch} />
                </ul>
                {generalBox}
                <PrimaryButton loading={loading} disabled={!rulesOk} label={L.save} loadingLabel={L.saving} isAr={isAr} />
              </form>
            </>
          )}

          {step === 'done' && (
            <div className="mt-5 grid justify-items-center gap-4 text-center">
              <FontAwesomeIcon icon={faCircleCheck} className="text-5xl text-emerald-600" />
              <p className="text-sm text-slate-600 dark:text-slate-300">{L.doneLead}</p>
              <Link to="/admin" className={primaryClass}>
                {L.toDashboard}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          )}

          {step === 'recovery' && (
            <>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{L.recoveryLead}</p>
              <form onSubmit={resetByRecovery} className="mt-5 space-y-4" noValidate>
                <div>
                  <label htmlFor="fp-username" className={labelClass}>{L.username}</label>
                  <IconInput id="fp-username" icon={faUser} type="text" value={rec.username} onChange={(e) => setRec((r) => ({ ...r, username: e.target.value }))} autoComplete="username" dir="ltr" />
                  <FieldErrors list={fieldError('username')} />
                </div>
                <div>
                  <label htmlFor="fp-rcode" className={labelClass}>{L.recoveryCode}</label>
                  <IconInput id="fp-rcode" icon={faKey} type="text" value={rec.code} onChange={(e) => setRec((r) => ({ ...r, code: e.target.value }))} className="font-mono tracking-wider" autoComplete="off" dir="ltr" />
                  <FieldErrors list={fieldError('code')} />
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.recoveryHint}</p>
                </div>
                <div>
                  <label htmlFor="fp-rnew" className={labelClass}>{L.newPassword}</label>
                  <PasswordInput id="fp-rnew" value={pw.password} onChange={(e) => setPw((p) => ({ ...p, password: e.target.value }))} show={showPw} onToggle={() => setShowPw(!showPw)} L={L} />
                  <FieldErrors list={fieldError('password')} />
                </div>
                <div>
                  <label htmlFor="fp-rconfirm" className={labelClass}>{L.confirmPassword}</label>
                  <PasswordInput id="fp-rconfirm" value={pw.confirm_password} onChange={(e) => setPw((p) => ({ ...p, confirm_password: e.target.value }))} show={showPw} L={L} />
                </div>
                {generalBox}
                <PrimaryButton loading={loading} label={L.change} loadingLabel={L.changing} isAr={isAr} />
              </form>
              <div className="mt-4 text-center">
                <button type="button" onClick={() => go('find')} className="text-sm font-semibold text-slate-500 hover:underline dark:text-slate-400">
                  {L.backToEmail}
                </button>
              </div>
            </>
          )}

          {step === 'recoveryDone' && recoveryResult && (
            <div className="mt-5 grid gap-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">{L.recoveryDoneLead}</p>
              <RecoveryCodeBox
                code={recoveryResult.code}
                L={{ title: L.newCodeTitle, copy: L.newCodeCopy, copied: L.newCodeCopied, warning: L.newCodeWarning }}
              />
              <Link to="/admin" className={primaryClass}>
                {L.toLogin}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          )}

          {step !== 'done' && (
            <div className="mt-3 text-center">
              <Link to="/admin" className="inline-flex min-h-11 items-center text-sm font-semibold text-plate-700 hover:underline dark:text-band">
                {L.back}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
