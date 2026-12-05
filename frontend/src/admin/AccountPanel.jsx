import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const T = {
  ar: {
    subtitle:
      'من هنا تغيّر اسم المستخدم أو كلمة المرور اللي بتدخل بيها لوحة التحكم. الحساب اللي بتعدّله هو حسابك انت بس، ولازم تكتب كلمة المرور الحالية قبل أي تغيير.',
    currentAccount: 'الحساب الحالي',
    currentPassword: 'كلمة المرور الحالية',
    currentPasswordHint: 'مطلوبة قبل تغيير الاسم أو كلمة المرور',
    username: 'اسم المستخدم',
    usernameHint: 'سيبها زي ما هي لو مش عايز تغيّرها',
    newPassword: 'كلمة المرور الجديدة',
    newPasswordHint: 'سيبها فاضية لو مش عايز تغيّرها',
    confirmPassword: 'تأكيد كلمة المرور الجديدة',
    save: 'حفظ التغييرات',
    saving: 'جاري الحفظ...',
    savedUsername: 'اتغيّر اسم المستخدم. استخدمه في الدخول من المرة الجاية.',
    savedPassword: 'اتغيّرت كلمة المرور. أي جهاز تاني فاتح اللوحة هيتقفل.',
    savedBoth: 'اتغيّر اسم المستخدم وكلمة المرور.',
    minLength: 'كلمة المرور {{n}} حروف على الأقل، ومش أرقام بس، ومش كلمة شائعة.',
    show: 'إظهار كلمة المرور',
    hide: 'إخفاء كلمة المرور',
    loading: 'بنحمّل بيانات الحساب...',
    loadError: 'مش قادر أجيب بيانات الحساب، جرّب تحديث الصفحة.',
    retry: 'جرّب تاني',
  },
  en: {
    subtitle:
      'Change the username or password you sign in to the dashboard with. This only edits your own account, and your current password is required before any change.',
    currentAccount: 'Signed in as',
    currentPassword: 'Current password',
    currentPasswordHint: 'Required before changing the username or the password',
    username: 'Username',
    usernameHint: 'Leave it as it is to keep the current one',
    newPassword: 'New password',
    newPasswordHint: 'Leave it empty to keep the current one',
    confirmPassword: 'Confirm new password',
    save: 'Save changes',
    saving: 'Saving...',
    savedUsername: 'Username changed. Use it the next time you sign in.',
    savedPassword: 'Password changed. Any other device signed in to the dashboard is now signed out.',
    savedBoth: 'Username and password changed.',
    minLength: 'The password must be at least {{n}} characters, not all digits, and not a common word.',
    show: 'Show password',
    hide: 'Hide password',
    loading: 'Loading your account...',
    loadError: 'Could not load your account, refresh the page.',
    retry: 'Try again',
  },
}

// أكواد الأخطاء اللي بترجع من السيرفر، مترجمة للغتين
const ERROR_TEXT = {
  ar: {
    current_password_required: 'اكتب كلمة المرور الحالية',
    wrong_current_password: 'كلمة المرور الحالية غلط',
    nothing_to_change: 'مفيش حاجة اتغيّرت. اكتب اسم مستخدم جديد أو كلمة مرور جديدة.',
    username_required: 'اسم المستخدم مش ينفع يبقى فاضي',
    username_too_long: 'اسم المستخدم طويل جدًا',
    username_invalid: 'اسم المستخدم فيه حروف مش مسموحة. استخدم حروف وأرقام و @ . + - _',
    username_taken: 'اسم المستخدم ده متاخد بالفعل، اختار غيره',
    password_mismatch: 'تأكيد كلمة المرور مش مطابق',
    password_unchanged: 'كلمة المرور الجديدة لازم تكون مختلفة عن الحالية',
    password_too_short: 'كلمة المرور قصيرة، لازم {{n}} حروف على الأقل',
    password_too_common: 'كلمة المرور دي شائعة جدًا، اختار واحدة أصعب',
    password_entirely_numeric: 'كلمة المرور مش ينفع تبقى أرقام بس',
    password_too_similar: 'كلمة المرور قريبة جدًا من اسم المستخدم أو بياناتك',
  },
  en: {
    current_password_required: 'Enter your current password',
    wrong_current_password: 'The current password is wrong',
    nothing_to_change: 'Nothing changed. Enter a new username or a new password.',
    username_required: 'The username cannot be empty',
    username_too_long: 'That username is too long',
    username_invalid: 'The username has characters that are not allowed. Use letters, digits and @ . + - _',
    username_taken: 'That username is already taken, pick another one',
    password_mismatch: 'The confirmation does not match the new password',
    password_unchanged: 'The new password must be different from the current one',
    password_too_short: 'The password is too short, it needs at least {{n}} characters',
    password_too_common: 'That password is too common, pick a harder one',
    password_entirely_numeric: 'The password cannot be all digits',
    password_too_similar: 'The password is too similar to the username or your details',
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
        className="absolute end-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:text-amber-500"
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
  const L = T[isAr ? 'ar' : 'en']
  const E = ERROR_TEXT[isAr ? 'ar' : 'en']
  const [state, setState] = useState('loading')
  const [account, setAccount] = useState(null)
  const [form, setForm] = useState({ current_password: '', username: '', password: '', confirm_password: '' })
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})
  const [done, setDone] = useState('')

  const fetchAccount = () =>
    api
      .get('/auth/account/')
      .then(({ data }) => {
        setAccount(data)
        setForm({ current_password: '', username: data.username, password: '', confirm_password: '' })
        setState('ready')
      })
      .catch(() => setState('error'))

  useEffect(() => {
    fetchAccount()
  }, [])

  const load = () => {
    setState('loading')
    fetchAccount()
  }

  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }))
    setDone('')
  }

  const msg = (item) => {
    const text = E[item.code] || item.message || item.code
    return text.replace('{{n}}', String(account?.password_min_length || 8))
  }
  const fieldErrors = (key) => (errors[key] || []).map(msg)

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setDone('')
    try {
      const { data } = await api.post('/auth/account/', { ...form, lang: isAr ? 'ar' : 'en' })
      const changed = data.changed || []
      setAccount((a) => ({ ...a, username: data.username }))
      setForm({ current_password: '', username: data.username, password: '', confirm_password: '' })
      setDone(
        changed.length === 2 ? L.savedBoth : changed.includes('password') ? L.savedPassword : L.savedUsername,
      )
      window.dispatchEvent(new Event('auth-change'))
    } catch (err) {
      const data = err?.response?.data
      setErrors(data?.errors || { detail: [{ code: 'unknown', message: data?.detail || '' }] })
    } finally {
      setSaving(false)
    }
  }

  if (state === 'loading')
    return <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.loading}</p>
  if (state === 'error')
    return (
      <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
        <p>{L.loadError}</p>
        <button onClick={load} className="mt-3 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white">
          {L.retry}
        </button>
      </div>
    )

  const general = fieldErrors('detail')

  return (
    <div className="max-w-3xl lg:max-w-none">
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>

      <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-800">
        <span className="font-bold text-slate-500 dark:text-slate-400">{L.currentAccount}:</span>
        <span className="font-black">{account.username}</span>
      </div>

      <form onSubmit={submit} className="mt-4 grid gap-5 rounded-2xl border border-slate-200 p-4 dark:border-slate-800" noValidate>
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

        <div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-600 disabled:opacity-60"
          >
            {saving ? L.saving : L.save}
          </button>
        </div>
      </form>
    </div>
  )
}
