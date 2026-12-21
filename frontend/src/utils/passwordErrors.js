// نصوص أخطاء كلمة المرور وكود الاستعادة، عربي وإنجليزي، مشتركة بين شاشة حسابي وصفحة الاستعادة.

export const ERROR_TEXT = {
  ar: {
    current_password_required: 'اكتب كلمة المرور الحالية',
    wrong_current_password: 'كلمة المرور الحالية غلط',
    nothing_to_change: 'مفيش حاجة اتغيّرت. غيّر اسم المستخدم أو الإيميل أو كلمة المرور.',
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
    email_required: 'الإيميل مش ينفع يبقى فاضي',
    email_invalid: 'الإيميل ده مش مكتوب صح',
    email_taken: 'الإيميل ده مستخدم في حساب تاني',
    login_required: 'اكتب الإيميل أو اسم المستخدم',
    account_not_found: 'مش لاقيين حساب بالبيانات دي. راجع الإيميل أو اسم المستخدم',
    invalid_email_code: 'الكود غلط أو انتهى. اطلب كود جديد لو عدّت 10 دقايق',
    reset_session_expired: 'انتهت المهلة. اطلب كود جديد من الأول',
  },
  en: {
    current_password_required: 'Enter your current password',
    wrong_current_password: 'The current password is wrong',
    nothing_to_change: 'Nothing changed. Change the username, the email or the password.',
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
    email_required: 'The email cannot be empty',
    email_invalid: 'That email is not valid',
    email_taken: 'That email is used by another account',
    login_required: 'Enter your email or username',
    account_not_found: 'No account matches that. Check the email or username',
    invalid_email_code: 'The code is wrong or expired. Request a new one after 10 minutes',
    reset_session_expired: 'The time ran out. Request a new code from the start',
  },
}

export function errorText(item, lang, minLength = 8) {
  const table = ERROR_TEXT[lang === 'en' ? 'en' : 'ar']
  const text = table[item?.code] || item?.message || item?.code || ''
  return String(text).replace('{{n}}', String(minLength || 8))
}
