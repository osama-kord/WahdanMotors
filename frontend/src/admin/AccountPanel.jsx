import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import PasswordField, { FieldErrors, NewPasswordFields } from '../components/PasswordField'
import { showToast } from '../components/Toast'
import { formatDate } from '../utils/dates'
import { errorText } from '../utils/passwordErrors'
import { EMPTY_PASSWORD, authErrorBoxClass, authInputClass, authLabelClass, passwordRules } from '../utils/passwordRules'

const primaryClass = 'min-h-11 rounded-lg bg-signal-500 px-5 text-sm font-bold text-white hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60'
const secondaryClass = 'min-h-11 rounded-lg border border-slate-300 px-5 text-sm font-bold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800'

function Section({ title, lead, action, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-lg font-extrabold">{title}</h2>
          {lead && <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{lead}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export default function AccountPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const tr = (ar, en) => (isAr ? ar : en)

  const [state, setState] = useState('loading')
  const [account, setAccount] = useState(null)
  const [recovery, setRecovery] = useState(null)
  const [profile, setProfile] = useState({ username: '', email: '' })
  const [open, setOpen] = useState('') // password | recovery
  const [current, setCurrent] = useState('') // كلمة المرور الحالية للفورم المفتوحة
  const [pw, setPw] = useState(EMPTY_PASSWORD)
  const [busy, setBusy] = useState('')
  const [errors, setErrors] = useState({ form: '' })
  const [code, setCode] = useState(null)

  const fetchRecovery = () => api.get('/auth/recovery/').then(({ data }) => setRecovery(data)).catch(() => setRecovery(null))
  const fetchAll = () => {
    fetchRecovery()
    return api.get('/auth/account/').then(({ data }) => {
      setAccount(data)
      setProfile({ username: data.username, email: data.email || '' })
      setState('ready')
    }).catch(() => setState('error'))
  }
  useEffect(() => { fetchAll() }, [])

  const profileChanged = account && (profile.username !== account.username || profile.email !== (account.email || ''))

  // فورم واحدة بس بتبقى مفتوحة، عشان كلمة المرور الحالية متتكتبش في مكان غلط
  const resetForms = (next = '') => {
    setOpen(next)
    setCurrent('')
    setPw(EMPTY_PASSWORD)
    setErrors({ form: '' })
  }
  const editProfile = (key) => (e) => {
    if (open) resetForms()
    setProfile((p) => ({ ...p, [key]: e.target.value }))
  }
  const cancelProfile = () => {
    setProfile({ username: account.username, email: account.email || '' })
    resetForms()
  }
  const openForm = (name) => {
    setProfile({ username: account.username, email: account.email || '' })
    resetForms(name)
  }

  const send = async (form, url, body, onDone) => {
    setBusy(form)
    setErrors({ form })
    try {
      const { data } = await api.post(url, { ...body, current_password: current, lang })
      resetForms()
      onDone(data)
    } catch (err) {
      const data = err?.response?.data
      setErrors({ form, ...(data?.errors || { detail: [{ code: 'generic', message: data?.detail || tr('مش قادرين نحفظ. راجع النت وجرّب تاني.', 'Could not save. Check your connection and try again.') }] }) })
    } finally {
      setBusy('')
    }
  }

  const saveProfile = (e) => {
    e.preventDefault()
    send('profile', '/auth/account/', profile, (data) => {
      setAccount((a) => ({ ...a, username: data.username, email: data.email }))
      setProfile({ username: data.username, email: data.email || '' })
      showToast(tr('بيانات الحساب اتحفظت', 'Account details saved'))
      window.dispatchEvent(new Event('auth-change'))
    })
  }
  const savePassword = (e) => {
    e.preventDefault()
    send('password', '/auth/account/', pw, (data) => {
      showToast(tr('كلمة المرور اتغيّرت، والأجهزة التانية هتخرج', 'Password changed. Other devices will be signed out'))
      setCode(data.recovery_code || null)
      if (data.recovery_code) fetchRecovery()
    })
  }
  const issueCode = (e) => {
    e.preventDefault()
    send('recovery', '/auth/recovery/issue/', {}, (data) => {
      setCode(data.code)
      fetchRecovery()
    })
  }

  const errs = (form, key) => (errors.form === form ? errors[key] || [] : []).map((item) => errorText(item, lang, account?.password_min_length))
  const general = (form) => errs(form, 'detail').map((text) => <div key={text} role="alert" className={authErrorBoxClass}>{text}</div>)
  // مع كل خانة «الحالية» لينك للي ناسيها، بيبعتله كود على الإيميل
  const currentField = (form, autoFocus) => (
    <div>
      <PasswordField id={`${form}-current`} label={tr('كلمة المرور الحالية', 'Current password')} value={current} onChange={setCurrent} autoFocus={autoFocus} errors={errs(form, 'current_password')} />
      <Link to="/forgot" state={{ login: account.email || account.username }} className="inline-flex min-h-11 items-center text-sm font-semibold text-plate-700 hover:underline dark:text-band">
        {tr('نسيتها؟ هنبعتلك كود على الإيميل', 'Forgot it? Get a code by email')}
      </Link>
    </div>
  )
  const buttons = (form, label, busyLabel, disabled, onCancel) => (
    <div className="flex flex-wrap gap-2 pt-1">
      <button type="submit" disabled={Boolean(busy) || disabled} className={primaryClass}>{busy === form ? busyLabel : label}</button>
      <button type="button" onClick={onCancel} className={secondaryClass}>{tr('إلغاء', 'Cancel')}</button>
    </div>
  )
  const saving = tr('بنحفظ...', 'Saving...')

  if (state === 'loading') return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{tr('بنحمّل بيانات الحساب...', 'Loading your account...')}</p>
  if (state === 'error')
    return (
      <div className="mt-6 grid max-w-3xl justify-items-start gap-3">
        <div role="alert" className={`${authErrorBoxClass} w-full`}>{tr('مش قادرين نجيب بيانات الحساب.', 'Could not load your account.')}</div>
        <button type="button" onClick={() => { setState('loading'); fetchAll() }} className={secondaryClass}>{tr('جرّب تاني', 'Try again')}</button>
      </div>
    )

  return (
    <div className="mt-6 grid max-w-3xl gap-4">
      <Section title={tr('بيانات الحساب', 'Account details')} lead={tr('بتدخل اللوحة بأي واحد فيهم، وكود «نسيت كلمة المرور» بيوصل على الإيميل.', 'You can sign in with either one. Password reset codes go to the email.')}>
        <form onSubmit={saveProfile} className="mt-5 space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            {[['email', tr('الإيميل', 'Email'), 'email'], ['username', tr('اسم المستخدم', 'Username'), 'username']].map(([key, label, auto]) => (
              <div key={key}>
                <label htmlFor={`account-${key}`} className={authLabelClass}>{label}</label>
                <input
                  id={`account-${key}`}
                  type={key === 'email' ? 'email' : 'text'}
                  dir="ltr"
                  className={authInputClass}
                  value={profile[key]}
                  onChange={editProfile(key)}
                  autoComplete={auto}
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-invalid={errs('profile', key).length > 0}
                  aria-describedby={errs('profile', key).length ? `account-${key}-error` : undefined}
                />
                <FieldErrors id={`account-${key}-error`} list={errs('profile', key)} />
              </div>
            ))}
          </div>
          {profileChanged && (
            <div className="max-w-md space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-400">{tr('اكتب كلمة المرور الحالية عشان نتأكد إنه انت.', 'Enter your current password to confirm it is you.')}</p>
              {currentField('profile')}
              {general('profile')}
              {buttons('profile', tr('حفظ', 'Save'), saving, !current, cancelProfile)}
            </div>
          )}
        </form>
      </Section>

      <Section
        title={tr('كلمة المرور', 'Password')}
        lead={tr('بعد التغيير هتفضل داخل من الجهاز ده، وأي جهاز تاني داخل بحسابك هيخرج.', 'After a change you stay signed in here, and any other device using your account is signed out.')}
        action={open !== 'password' && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => openForm('password')} className={secondaryClass}>{tr('تغيير كلمة المرور', 'Change password')}</button>
            <Link to="/forgot" state={{ login: account.email || account.username }} className={`${secondaryClass} inline-flex items-center`}>{tr('نسيت كلمة المرور؟', 'Forgot password?')}</Link>
          </div>
        )}
      >
        {open === 'password' && (
          <form onSubmit={savePassword} className="mt-5 max-w-md space-y-4" noValidate>
            <input type="text" name="username" autoComplete="username" value={account.username} readOnly hidden />
            {currentField('password', true)}
            <NewPasswordFields idPrefix="account" value={pw} onChange={setPw} errors={errs('password', 'password')} minLength={account.password_min_length} />
            {general('password')}
            {buttons('password', tr('تغيير كلمة المرور', 'Change password'), saving, !current || !passwordRules(pw, account.password_min_length).ok, () => resetForms())}
          </form>
        )}
      </Section>

      <Section
        title={tr('كود الاستعادة', 'Recovery code')}
        lead={
          <>
            {tr('بترجع بيه لو نسيت كلمة المرور ومش قادر تفتح الإيميل.', 'Gets you back in if you forget your password and cannot open your email.')}{' '}
            {recovery && (recovery.has_code
              ? tr(`آخر كود اتعمل: ${formatDate(recovery.created_at, isAr)}.`, `Last code created: ${formatDate(recovery.created_at, isAr)}.`)
              : tr('لسه معملتش كود.', 'You have no code yet.'))}
          </>
        }
        action={open !== 'recovery' && <button type="button" onClick={() => { setCode(null); openForm('recovery') }} className={secondaryClass}>{recovery?.has_code ? tr('كود جديد', 'New code') : tr('اعمل كود', 'Create a code')}</button>}
      >
        {code && (
          <div className="mt-4">
            <RecoveryCodeBox
              code={code}
              L={{
                title: tr('كود الاستعادة الجديد', 'Your new recovery code'),
                copy: tr('انسخ الكود', 'Copy the code'),
                copied: tr('اتنسخ ✓', 'Copied ✓'),
                warning: tr('احفظه بره الموقع دلوقتي، مش هيظهر تاني. أي كود قديم وقف.', 'Save it outside this site now, it will not be shown again. Any older code has stopped working.'),
              }}
            />
          </div>
        )}
        {open === 'recovery' && (
          <form onSubmit={issueCode} className="mt-5 max-w-md space-y-4" noValidate>
            {currentField('recovery', true)}
            {general('recovery')}
            {buttons('recovery', tr('اعمل الكود', 'Create the code'), tr('بنعمل الكود...', 'Creating...'), !current, () => resetForms())}
          </form>
        )}
      </Section>
    </div>
  )
}
