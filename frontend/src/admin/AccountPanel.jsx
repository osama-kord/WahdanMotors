import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import RecoveryCodeBox from '../components/RecoveryCodeBox'
import { errorText } from '../utils/passwordErrors'
import FormActions from '../components/FormActions'
import { formatDate } from '../utils/dates'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    subtitle:
      'من هنا تغيّر اسم المستخدم أو الإيميل أو كلمة المرور اللي بتدخل بيها لوحة التحكم. الحساب اللي بتعدّله هو حسابك انت بس، ولازم تكتب كلمة المرور الحالية قبل أي تغيير.',
    currentAccount: 'الحساب الحالي',
    currentPassword: 'كلمة المرور الحالية',
    currentPasswordHint: 'مطلوبة قبل تغيير الاسم أو كلمة المرور',
    username: 'اسم المستخدم',
    usernameHint: 'سيبها زي ما هي لو مش عايز تغيّرها',
    email: 'الإيميل',
    emailHint: 'لو نسيت كلمة المرور، كود الاسترجاع بيوصل على الإيميل ده',
    newPassword: 'كلمة المرور الجديدة',
    newPasswordHint: 'سيبها فاضية لو مش عايز تغيّرها',
    confirmPassword: 'تأكيد كلمة المرور الجديدة',
    save: 'حفظ التغييرات',
    saving: 'جاري الحفظ...',
    savedUsername: 'اتغيّر اسم المستخدم. استخدمه في الدخول من المرة الجاية.',
    savedPassword: 'اتغيّرت كلمة المرور. أي جهاز تاني فاتح اللوحة هيتقفل.',
    savedBoth: 'اتغيّر اسم المستخدم وكلمة المرور.',
    savedEmail: 'اتحفظت التغييرات.',
    minLength: 'كلمة المرور {{n}} حروف على الأقل، ومش أرقام بس، ومش كلمة شائعة.',
    show: 'إظهار كلمة المرور',
    hide: 'إخفاء كلمة المرور',
    loading: 'بنحمّل بيانات الحساب...',
    loadError: 'مش قادر أجيب بيانات الحساب، جرّب تحديث الصفحة.',
    retry: 'جرّب تاني',
    recoveryTitle: 'كود الاستعادة',
    recoverySubtitle:
      'طريقة تانية ترجع بيها لو نسيت كلمة المرور، حتى من غير إيميل. بيظهر مرة واحدة بس، فاحفظه بره البرنامج (ورقة أو مدير كلمات مرور).',
    recoveryNone: 'مفيش كود لسه — اعمل واحد دلوقتي.',
    recoveryHas: 'آخر كود اتعمل: {{date}}',
    recoveryButton: 'اعمل كود جديد',
    recoveryMaking: 'بنعمل الكود...',
    recoveryPassword: 'كلمة المرور الحالية',
    recoveryPasswordHint: 'مطلوبة عشان نتأكد إنك انت',
    codeTitle: 'كود الاستعادة الجديد',
    codeCopy: 'انسخ الكود',
    codeCopied: 'اتنسخ ✓',
    codeWarning:
      'ده آخر مرة الكود هيظهر فيها. لو ضاع، اعمل كود جديد من نفس الشاشة. أي كود قديم وقف خلاص.',
    codeAfterPassword: 'اتغيّرت كلمة المرور والكود القديم وقف. ده الكود الجديد بتاعك:',
  },
  en: {
    subtitle:
      'Change the username or password you sign in to the dashboard with. This only edits your own account, and your current password is required before any change.',
    currentAccount: 'Signed in as',
    currentPassword: 'Current password',
    currentPasswordHint: 'Required before changing the username or the password',
    username: 'Username',
    usernameHint: 'Leave it as it is to keep the current one',
    email: 'Email',
    emailHint: 'If you forget your password, the reset code is sent to this email',
    newPassword: 'New password',
    newPasswordHint: 'Leave it empty to keep the current one',
    confirmPassword: 'Confirm new password',
    save: 'Save changes',
    saving: 'Saving...',
    savedUsername: 'Username changed. Use it the next time you sign in.',
    savedPassword: 'Password changed. Any other device signed in to the dashboard is now signed out.',
    savedBoth: 'Username and password changed.',
    savedEmail: 'Changes saved.',
    minLength: 'The password must be at least {{n}} characters, not all digits, and not a common word.',
    show: 'Show password',
    hide: 'Hide password',
    loading: 'Loading your account...',
    loadError: 'Could not load your account, refresh the page.',
    retry: 'Try again',
    recoveryTitle: 'Recovery code',
    recoverySubtitle:
      'Another way back in if you forget your password, even without email. It is shown once, so keep it outside the app (on paper or in a password manager).',
    recoveryNone: 'No code yet - create one now.',
    recoveryHas: 'Last code created: {{date}}',
    recoveryButton: 'Create a new code',
    recoveryMaking: 'Creating the code...',
    recoveryPassword: 'Current password',
    recoveryPasswordHint: 'Required so we know it is you',
    codeTitle: 'Your new recovery code',
    codeCopy: 'Copy the code',
    codeCopied: 'Copied ✓',
    codeWarning:
      'This is the only time the code is shown. If it is lost, create a new one from this screen. Any older code stops working.',
    codeAfterPassword: 'The password changed and the old code stopped working. Here is your new code:',
  },
}

function PasswordInput({ id, value, onChange, placeholder, autoComplete, label, L }) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        className={`${inputClass} pe-11`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-label={label}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        title={show ? L.hide : L.show}
        aria-label={show ? L.hide : L.show}
        className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:text-signal-500"
        tabIndex={-1}
      >
        <FontAwesomeIcon icon={show ? faEyeSlash : faEye} />
      </button>
    </div>
  )
}

export default function AccountPanel() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const lang = isAr ? 'ar' : 'en'
  const L = T[lang]
  const [state, setState] = useState('loading')
  const [account, setAccount] = useState(null)
  const [form, setForm] = useState({ current_password: '', username: '', email: '', password: '', confirm_password: '' })
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState('')
  const [code, setCode] = useState(null)
  const [codeNote, setCodeNote] = useState('')
  const [recovery, setRecovery] = useState(null)
  const [recoveryPassword, setRecoveryPassword] = useState('')
  const [issuing, setIssuing] = useState(false)
  const [recoveryError, setRecoveryError] = useState('')

  const fetchAccount = () =>
    api
      .get('/auth/account/')
      .then(({ data }) => {
        setAccount(data)
        setForm({ current_password: '', username: data.username, email: data.email || '', password: '', confirm_password: '' })
        setState('ready')
      })
      .catch(() => setState('error'))

  const fetchRecovery = () =>
    api
      .get('/auth/recovery/')
      .then(({ data }) => setRecovery(data))
      .catch(() => setRecovery(null))

  useEffect(() => {
    fetchAccount()
    fetchRecovery()
  }, [])

  const load = () => {
    setState('loading')
    fetchAccount()
    fetchRecovery()
  }

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setDone('')
  }

  const msg = (item) => errorText(item, lang, account?.password_min_length)
  const fieldErrors = (key) => (errors[key] || []).map(msg)

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setDone('')
    try {
      const { data } = await api.post('/auth/account/', { ...form, lang })
      const changed = data.changed || []
      setAccount((a) => ({ ...a, username: data.username, email: data.email }))
      setForm({ current_password: '', username: data.username, email: data.email || '', password: '', confirm_password: '' })
      const onlyUsername = changed.length === 1 && changed[0] === 'username'
      const onlyPassword = changed.length === 1 && changed[0] === 'password'
      const userAndPass = changed.length === 2 && changed.includes('username') && changed.includes('password')
      setDone(onlyUsername ? L.savedUsername : onlyPassword ? L.savedPassword : userAndPass ? L.savedBoth : L.savedEmail)
      if (data.recovery_code) {
        setCode(data.recovery_code)
        setCodeNote(L.codeAfterPassword)
        fetchRecovery()
      }
      window.dispatchEvent(new Event('auth-change'))
    } catch (err) {
      const data = err?.response?.data
      setErrors(data?.errors || { detail: [{ code: 'unknown', message: data?.detail || '' }] })
    } finally {
      setSaving(false)
    }
  }

  const issueCode = async (e) => {
    e.preventDefault()
    setIssuing(true)
    setRecoveryError('')
    setCode(null)
    try {
      const { data } = await api.post('/auth/recovery/issue/', { current_password: recoveryPassword, lang })
      setCode(data.code)
      setCodeNote('')
      setRecoveryPassword('')
      fetchRecovery()
    } catch (err) {
      const data = err?.response?.data
      const first = data?.errors?.current_password?.[0]
      setRecoveryError(first ? msg(first) : data?.detail || L.loadError)
    } finally {
      setIssuing(false)
    }
  }

  if (state === 'loading')
    return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.loading}</p>
  if (state === 'error')
    return (
      <div className="mt-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
        <p>{L.loadError}</p>
        <button onClick={load} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white">
          {L.retry}
        </button>
      </div>
    )

  const general = fieldErrors('detail')
  const lastCode = recovery?.created_at ? formatDate(recovery.created_at, isAr) : ''

  return (
    <div className="max-w-3xl lg:max-w-none">
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>

      <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800 bg-white dark:bg-slate-900">
        <span className="font-bold text-slate-500 dark:text-slate-400">{L.currentAccount}:</span>
        <span className="font-extrabold">{account.username}</span>
      </div>

      {code && (
        <div className="mt-4">
          {codeNote && <p className="mb-2 text-sm font-semibold">{codeNote}</p>}
          <RecoveryCodeBox
            code={code}
            L={{ title: L.codeTitle, copy: L.codeCopy, copied: L.codeCopied, warning: L.codeWarning }}
          />
        </div>
      )}

      <form onSubmit={submit} className="mt-4 grid gap-5 rounded-xl border border-slate-200 p-4 dark:border-slate-800 bg-white dark:bg-slate-900" noValidate>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="account-username">
              {L.username}
            </label>
            <input
              id="account-username"
              className={inputClass}
              value={form.username}
              onChange={set('username')}
              autoComplete="username"
              dir="ltr"
            />
            {fieldErrors('username').map((text) => (
              <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                {text}
              </p>
            ))}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.usernameHint}</p>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="account-email">
              {L.email}
            </label>
            <input
              id="account-email"
              type="email"
              className={inputClass}
              value={form.email}
              onChange={set('email')}
              autoComplete="email"
              dir="ltr"
            />
            {fieldErrors('email').map((text) => (
              <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                {text}
              </p>
            ))}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.emailHint}</p>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="account-current">
              {L.currentPassword}
            </label>
            <PasswordInput
              id="account-current"
              value={form.current_password}
              onChange={set('current_password')}
              placeholder=""
              autoComplete="current-password"
              label={L.currentPassword}
              L={L}
            />
            {fieldErrors('current_password').map((text) => (
              <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                {text}
              </p>
            ))}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.currentPasswordHint}</p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="account-new">
              {L.newPassword}
            </label>
            <PasswordInput
              id="account-new"
              value={form.password}
              onChange={set('password')}
              placeholder=""
              autoComplete="new-password"
              label={L.newPassword}
              L={L}
            />
            {fieldErrors('password').map((text) => (
              <p key={text} className="mt-1 text-sm text-red-700 dark:text-red-400">
                {text}
              </p>
            ))}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.newPasswordHint}</p>
          </div>
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="account-confirm">
              {L.confirmPassword}
            </label>
            <PasswordInput
              id="account-confirm"
              value={form.confirm_password}
              onChange={set('confirm_password')}
              placeholder=""
              autoComplete="new-password"
              label={L.confirmPassword}
              L={L}
            />
          </div>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {L.minLength.replace('{{n}}', String(account.password_min_length || 8))}
        </p>

        {general.map((text) => (
          <p key={text} className="text-sm font-semibold text-red-700 dark:text-red-400">
            {text}
          </p>
        ))}
        {done && <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{done}</p>}

        <FormActions>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-signal-500 px-5 py-2.5 text-sm font-bold text-white hover:bg-signal-600 disabled:opacity-60"
          >
            {saving ? L.saving : L.save}
          </button>
        </FormActions>
      </form>

      <form onSubmit={issueCode} className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800 bg-white dark:bg-slate-900" noValidate>
        <div>
          <h3 className="font-extrabold">{L.recoveryTitle}</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{L.recoverySubtitle}</p>
          <p className="mt-2 text-sm font-semibold">
            {recovery?.has_code ? L.recoveryHas.replace('{{date}}', lastCode) : L.recoveryNone}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 sm:items-start">
          <div>
            <label className="text-xs font-bold text-slate-500 dark:text-slate-400" htmlFor="recovery-password">
              {L.recoveryPassword}
            </label>
            <PasswordInput
              id="recovery-password"
              value={recoveryPassword}
              onChange={(e) => {
                setRecoveryPassword(e.target.value)
                setRecoveryError('')
              }}
              placeholder=""
              autoComplete="current-password"
              label={L.recoveryPassword}
              L={L}
            />
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.recoveryPasswordHint}</p>
            {recoveryError && <p className="mt-1 text-sm text-red-700 dark:text-red-400">{recoveryError}</p>}
          </div>
          <FormActions className="sm:pt-5">
            <button
              type="submit"
              disabled={issuing}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              {issuing ? L.recoveryMaking : L.recoveryButton}
            </button>
          </FormActions>
        </div>
      </form>
    </div>
  )
}
