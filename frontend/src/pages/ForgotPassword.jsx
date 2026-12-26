import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleCheck } from '@fortawesome/free-solid-svg-icons'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import AuthShell from '../components/AuthShell'
import { FieldErrors, NewPasswordFields } from '../components/PasswordField'
import { errorText } from '../utils/passwordErrors'
import { EMPTY_PASSWORD, authErrorBoxClass, authInputClass, authLabelClass, authPrimaryClass, passwordRules } from '../utils/passwordRules'

// استرجاع كلمة المرور:
// الإيميل أو الاسم ← الكود (6 خانات) ← كلمة مرور جديدة ← دخول على طول.
// مبنقولش الحساب موجود ولا لأ، عشان محدش يعرف مين مسجّل.

const RESEND_SECONDS = 60

const T = {
  ar: {
    findTitle: 'نسيت كلمة المرور؟',
    findLead: 'اكتب الإيميل أو اسم المستخدم، وهنبعتلك كود تختار بيه كلمة مرور جديدة.',
    sendCode: 'ابعت الكود',
    sendingCode: 'بنبعت الكود...',
    changeLogin: 'تعديل',
    login: 'الإيميل أو اسم المستخدم',
    codeTitle: 'اكتب الكود',
    codeLead: 'لو {{login}} مسجّل عندنا، هيوصل كود من 6 أرقام على إيميل الحساب. الكود صالح 10 دقايق.',
    codeLabel: 'الكود',
    verify: 'تأكيد',
    verifying: 'بنتأكد...',
    resend: 'ابعت كود جديد',
    resendIn: 'تقدر تطلب كود جديد بعد {{t}}',
    resent: 'طلبنا كود جديد. القديم وقف.',
    noEmail: 'الكود موصلش؟ بص في الـ Spam، واتأكد إن الإيميل أو الاسم مكتوب صح.',
    passwordTitle: 'اختار كلمة مرور جديدة',
    passwordLead: 'بعد الحفظ هتدخل على طول، وأي جهاز تاني داخل بحسابك هيخرج.',
    save: 'حفظ ودخول',
    saving: 'بنحفظ...',
    doneTitle: 'كلمة المرور اتغيرت',
    doneLead: 'دخلناك على حسابك. بنوديك لوحة التحكم دلوقتي...',
    toDashboard: 'روح للوحة التحكم',
    useRecovery: 'عندي كود استعادة بدل الإيميل',
    backToEmail: 'رجوع للاسترجاع بالإيميل',
    back: 'رجوع لتسجيل الدخول',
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
    findTitle: 'Forgot your password?',
    findLead: 'Enter your email or username and we will send a code to set a new password.',
    sendCode: 'Send the code',
    sendingCode: 'Sending the code...',
    changeLogin: 'Change',
    login: 'Email or username',
    codeTitle: 'Enter the code',
    codeLead: 'If {{login}} is registered, a 6-digit code is on its way to the account email. It is valid for 10 minutes.',
    codeLabel: 'Code',
    verify: 'Continue',
    verifying: 'Checking...',
    resend: 'Send a new code',
    resendIn: 'You can ask for a new code in {{t}}',
    resent: 'New code requested. The old one stopped working.',
    noEmail: 'No code? Check spam, and make sure the email or username is right.',
    passwordTitle: 'Choose a new password',
    passwordLead: 'You will be signed in after saving, and any other device using your account is signed out.',
    save: 'Save and sign in',
    saving: 'Saving...',
    doneTitle: 'Password changed',
    doneLead: 'You are signed in. Taking you to the dashboard...',
    toDashboard: 'Go to the dashboard',
    useRecovery: 'I have a recovery code instead',
    backToEmail: 'Back to reset by email',
    back: 'Back to sign in',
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
          autoFocus={i === 0}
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

const formatSeconds = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function ForgotPassword() {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const L = T[lang]

  // find | code | password | done | recovery | recoveryDone
  const [step, setStep] = useState('find')
  const [login, setLogin] = useState(() => location.state?.login || '')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [pw, setPw] = useState(EMPTY_PASSWORD)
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

  const sendCode = async () => {
    const err = await run(async () => {
      await api.post('/auth/forgot-password/', { login, lang })
      setCode('')
      setSentTo(login.trim())
      setCooldown(RESEND_SECONDS)
    })
    return !err
  }

  const requestCode = async (e) => {
    e.preventDefault()
    // نفس الحساب والكود لسه مبعوت: نرجع لخانة الكود من غير ما نبعت واحد تاني
    if (cooldown > 0 && sentTo === login.trim()) return go('code')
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
      setPw(EMPTY_PASSWORD)
      go('password')
    }).then((err) => {
      if (err) setCode('')
    })
  }

  const rulesOk = passwordRules(pw).ok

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
    <div key={text} role="alert" className={authErrorBoxClass}>
      {text}
    </div>
  ))

  const title = {
    find: L.findTitle,
    code: L.codeTitle,
    password: L.passwordTitle,
    done: L.doneTitle,
    recovery: L.recoveryTitle,
    recoveryDone: L.doneTitle,
  }[step]

  const lead = {
    find: L.findLead,
    code: (
      <>
        {L.codeLead.split('{{login}}')[0]}
        <bdi dir="ltr" className="font-bold text-slate-900 dark:text-white">{login.trim()}</bdi>
        {L.codeLead.split('{{login}}')[1]}
      </>
    ),
    password: L.passwordLead,
    recovery: L.recoveryLead,
    recoveryDone: L.recoveryDoneLead,
  }[step]

  const submitButton = (label, loadingLabel, disabled) => (
    <button type="submit" disabled={loading || disabled} className={authPrimaryClass}>{loading ? loadingLabel : label}</button>
  )
  const linkClass = 'inline-flex min-h-11 items-center text-sm font-semibold text-plate-700 hover:underline disabled:opacity-60 dark:text-band'
  const textInput = (id, label, value, onChange, errorKey, props = {}) => (
    <div>
      <label htmlFor={id} className={authLabelClass}>{label}</label>
      <input
        id={id}
        type="text"
        dir="ltr"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoCapitalize="none"
        spellCheck={false}
        aria-invalid={fieldError(errorKey).length > 0}
        aria-describedby={fieldError(errorKey).length ? `${id}-error` : undefined}
        className={authInputClass}
        {...props}
      />
      <FieldErrors id={`${id}-error`} list={fieldError(errorKey)} />
    </div>
  )

  return (
    <AuthShell title={title} lead={lead} homeLabel={isAr ? 'وهدان موتورز' : 'Wahdan Motors'}>
      {step === 'find' && (
        <form onSubmit={requestCode} className="mt-6 space-y-4" noValidate>
          {textInput('fp-login', L.login, login, setLogin, 'login', { autoComplete: 'username', autoFocus: true })}
          {generalBox}
          {submitButton(L.sendCode, L.sendingCode, !login.trim())}
        </form>
      )}

      {step === 'code' && (
        <>
          <button type="button" onClick={() => go('find')} className={linkClass}>{L.changeLogin}</button>
          <form onSubmit={(e) => { e.preventDefault(); verify() }} className="mt-3 space-y-4" noValidate>
            <CodeBoxes value={code} onChange={(v) => { setCode(v); setErrors({}) }} onComplete={verify} disabled={loading} label={L.codeLabel} />
            <FieldErrors list={fieldError('code')} />
            {notice && <p role="status" className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{notice}</p>}
            {generalBox}
            {submitButton(L.verify, L.verifying, !/^\d{6}$/.test(code))}
          </form>
          <div className="mt-3 text-center text-sm">
            {cooldown > 0 ? (
              <p className="flex min-h-11 items-center justify-center text-slate-600 dark:text-slate-400">{L.resendIn.replace('{{t}}', formatSeconds(cooldown))}</p>
            ) : (
              <button type="button" onClick={resend} disabled={loading} className={linkClass}>{L.resend}</button>
            )}
            <p className="text-slate-600 dark:text-slate-400">{L.noEmail}</p>
          </div>
        </>
      )}

      {step === 'password' && (
        <form onSubmit={savePassword} className="mt-6 space-y-4" noValidate>
          <input type="text" name="username" autoComplete="username" value={login} readOnly hidden />
          <NewPasswordFields idPrefix="fp" value={pw} onChange={setPw} errors={fieldError('password')} autoFocus />
          {generalBox}
          {submitButton(L.save, L.saving, !rulesOk)}
        </form>
      )}

      {step === 'done' && (
        <div role="status" className="mt-5 grid justify-items-center gap-4 text-center">
          <FontAwesomeIcon icon={faCircleCheck} className="text-5xl text-emerald-600" />
          <p className="text-sm text-slate-600 dark:text-slate-300">{L.doneLead}</p>
          <Link to="/admin" className={authPrimaryClass}>{L.toDashboard}</Link>
        </div>
      )}

      {step === 'recovery' && (
        <form onSubmit={resetByRecovery} className="mt-6 space-y-4" noValidate>
          {textInput('fp-username', L.username, rec.username, (username) => setRec((v) => ({ ...v, username })), 'username', { autoComplete: 'username', autoFocus: true })}
          {textInput('fp-rcode', L.recoveryCode, rec.code, (value) => setRec((v) => ({ ...v, code: value })), 'code', { autoComplete: 'off' })}
          <NewPasswordFields idPrefix="fp-r" value={pw} onChange={setPw} errors={fieldError('password')} />
          {generalBox}
          {submitButton(L.change, L.changing, !rec.username.trim() || !rec.code.trim() || !rulesOk)}
        </form>
      )}

      {step === 'recoveryDone' && recoveryResult && (
        <div className="mt-5 grid gap-4">
          <RecoveryCodeBox
            code={recoveryResult.code}
            L={{ title: L.newCodeTitle, copy: L.newCodeCopy, copied: L.newCodeCopied, warning: L.newCodeWarning }}
          />
          <Link to="/admin" className={authPrimaryClass}>{L.toLogin}</Link>
        </div>
      )}

      {!['done', 'recoveryDone'].includes(step) && (
        <div className="mt-4 grid justify-items-center border-t border-slate-200 pt-3 dark:border-slate-800">
          {['find', 'code'].includes(step) && (
            <button type="button" onClick={() => { setPw(EMPTY_PASSWORD); go('recovery') }} className={linkClass}>{L.useRecovery}</button>
          )}
          {step === 'recovery' && (
            <button type="button" onClick={() => { setPw(EMPTY_PASSWORD); go('find') }} className={linkClass}>{L.backToEmail}</button>
          )}
          <Link to="/admin" className={linkClass}>{L.back}</Link>
        </div>
      )}
    </AuthShell>
  )
}
