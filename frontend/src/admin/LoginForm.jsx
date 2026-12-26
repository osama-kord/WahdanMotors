import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import AuthShell from '../components/AuthShell'
import PasswordField, { FieldErrors } from '../components/PasswordField'
import { authErrorBoxClass, authInputClass, authLabelClass, authPrimaryClass } from '../utils/passwordRules'

export default function LoginForm({ onLogin }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const tr = (ar, en) => (isAr ? ar : en)
  const [login, setLogin] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [missing, setMissing] = useState({})
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const empty = {
      login: login.trim() ? [] : [tr('اكتب الإيميل أو اسم المستخدم', 'Enter your email or username')],
      password: password ? [] : [tr('اكتب كلمة المرور', 'Enter your password')],
    }
    setMissing(empty)
    setError('')
    if (empty.login.length || empty.password.length) {
      document.getElementById(empty.login.length ? 'login-username' : 'login-password')?.focus()
      return
    }
    setLoading(true)
    try {
      await api.post('/auth/login/', { username: login.trim(), password, remember, lang: i18n.language })
      window.dispatchEvent(new Event('auth-change'))
      onLogin()
    } catch (err) {
      const { status, data } = err?.response || {}
      if (data?.code === 'bad_credentials') {
        setError(tr('الإيميل أو كلمة المرور غلط. راجعهم وجرّب تاني.', 'Wrong email or password. Check them and try again.'))
        setPassword('')
        document.getElementById('login-password')?.focus()
      } else if ((status === 429 || data?.code === 'disabled') && data?.detail) {
        setError(data.detail)
      } else if (!status) {
        setError(tr('مفيش اتصال بالسيرفر. راجع النت وجرّب تاني.', 'Cannot reach the server. Check your connection and try again.'))
      } else {
        setError(tr('حصلت مشكلة عندنا. جرّب تاني بعد شوية.', 'Something went wrong on our side. Try again shortly.'))
      }
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title={t('admin.loginTitle')}
      lead={tr('ادخل بحسابك على لوحة تحكم وهدان موتورز.', 'Use your account to open the Wahdan Motors dashboard.')}
      homeLabel={tr('وهدان موتورز', 'Wahdan Motors')}
    >
      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {error && <div role="alert" className={authErrorBoxClass}>{error}</div>}
        <div>
          <label htmlFor="login-username" className={authLabelClass}>{tr('الإيميل أو اسم المستخدم', 'Email or username')}</label>
          <input
            id="login-username"
            className={authInputClass}
            dir="ltr"
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            aria-invalid={Boolean(missing.login?.length)}
            aria-describedby={missing.login?.length ? 'login-username-error' : undefined}
          />
          <FieldErrors id="login-username-error" list={missing.login || []} />
        </div>
        <PasswordField id="login-password" label={t('admin.password')} value={password} onChange={setPassword} errors={missing.password} />
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-5 w-5 accent-signal-500" />
            {tr('خليني مسجّل دخول', 'Keep me signed in')}
          </label>
          <Link to="/forgot" state={{ login: login.trim() }} className="inline-flex min-h-11 items-center text-sm font-semibold text-plate-700 hover:underline dark:text-band">
            {t('admin.forgotPassword')}
          </Link>
        </div>
        <button type="submit" disabled={loading} className={authPrimaryClass}>
          {loading ? t('admin.loggingIn') : t('admin.login')}
        </button>
      </form>
    </AuthShell>
  )
}
