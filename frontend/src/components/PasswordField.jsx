import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircle, faCircleCheck, faEye, faEyeSlash } from '@fortawesome/free-solid-svg-icons'
import { authInputClass, authLabelClass, passwordRules } from '../utils/passwordRules'

/** خانة كلمة مرور بزرار إظهار، وأخطاؤها تحتها. */
export default function PasswordField({ id, label, value, onChange, autoComplete = 'current-password', autoFocus, errors = [] }) {
  const { t } = useTranslation()
  const [show, setShow] = useState(false)
  return (
    <div>
      <label htmlFor={id} className={authLabelClass}>{label}</label>
      <div className="relative">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          dir="ltr"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={errors.length > 0}
          aria-describedby={errors.length ? `${id}-error` : undefined}
          className={`${authInputClass} pr-12`}
        />
        <button
          type="button"
          onClick={() => setShow(!show)}
          aria-label={show ? t('admin.hidePassword') : t('admin.showPassword')}
          aria-pressed={show}
          className="absolute right-0.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <FontAwesomeIcon icon={show ? faEyeSlash : faEye} />
        </button>
      </div>
      <FieldErrors id={`${id}-error`} list={errors} />
    </div>
  )
}

export function FieldErrors({ id, list }) {
  if (!list.length) return null
  return (
    <div id={id} role="alert">
      {list.map((text) => <p key={text} className="mt-1.5 text-sm text-red-700 dark:text-red-400">{text}</p>)}
    </div>
  )
}

/** كلمة مرور جديدة + تأكيدها، والشروط بتعلّم صح وانت بتكتب. */
export function NewPasswordFields({ idPrefix, value, onChange, errors = [], autoFocus, minLength }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const rules = passwordRules(value, minLength)
  const list = [
    [rules.length, isAr ? `${rules.min} حروف على الأقل` : `At least ${rules.min} characters`],
    [rules.notDigits, isAr ? 'مش أرقام بس' : 'Not only digits'],
    [rules.match, isAr ? 'الخانتين زي بعض' : 'Both fields match'],
  ]
  return (
    <>
      <PasswordField id={`${idPrefix}-new`} label={isAr ? 'كلمة المرور الجديدة' : 'New password'} value={value.password} onChange={(password) => onChange({ ...value, password })} autoComplete="new-password" autoFocus={autoFocus} errors={errors} />
      <PasswordField id={`${idPrefix}-confirm`} label={isAr ? 'اكتبها تاني للتأكيد' : 'Type it again'} value={value.confirm_password} onChange={(confirm_password) => onChange({ ...value, confirm_password })} autoComplete="new-password" />
      <ul className="space-y-1">
        {list.map(([ok, text]) => (
          <li key={text} className={`flex items-center gap-2 text-sm ${ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-400'}`}>
            <FontAwesomeIcon icon={ok ? faCircleCheck : faCircle} className={ok ? '' : 'text-[0.45rem]'} fixedWidth />
            {text}
          </li>
        ))}
      </ul>
    </>
  )
}
