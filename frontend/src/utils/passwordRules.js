// الشروط اللي المتصفح يقدر يتأكد منها. الشائعة والقريبة من الاسم السيرفر بيرفضها.
export function passwordRules({ password, confirm_password }, min = 8) {
  const length = password.length >= min
  const notDigits = password !== '' && !/^\d+$/.test(password)
  const match = password !== '' && password === confirm_password
  return { min, length, notDigits, match, ok: length && notDigits && match }
}

export const EMPTY_PASSWORD = { password: '', confirm_password: '' }

export const authInputClass =
  'min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 aria-invalid:border-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-plate-900'
export const authLabelClass = 'mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-200'
export const authPrimaryClass =
  'flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-signal-500 px-6 text-base font-bold text-white transition-colors hover:bg-signal-600 disabled:cursor-not-allowed disabled:opacity-60'
export const authErrorBoxClass =
  'rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300'
