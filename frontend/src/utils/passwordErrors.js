// نصوص أخطاء كلمة المرور وكود الاستعادة، عربي وإنجليزي، مشتركة بين شاشة حسابي وصفحة الاستعادة.

export const ERROR_TEXT = {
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
    invalid_code: 'الكود غلط. راجع الكود أو استخدم آخر كود اتعمل',
    too_many_attempts: 'محاولات كتير غلط. استنى شوية وبعدين جرّب تاني',
    username_unknown: 'اسم المستخدم أو الكود غلط',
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
    invalid_code: 'That code is wrong. Check it, or use the latest code you were given',
    too_many_attempts: 'Too many wrong attempts. Wait a bit and try again',
    username_unknown: 'The username or the code is wrong',
  },
}

export function errorText(item, lang, minLength = 8) {
  const table = ERROR_TEXT[lang === 'en' ? 'en' : 'ar']
  const text = table[item?.code] || item?.message || item?.code || ''
  return String(text).replace('{{n}}', String(minLength || 8))
}
