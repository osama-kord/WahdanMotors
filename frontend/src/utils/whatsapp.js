const EG_COUNTRY_CODE = '20'

// Normalise any Egyptian number we may have stored into the international form
// wa.me needs: country code, no plus, no leading zero.
//   01012345678 / 1012345678 / +201012345678 / 00201012345678 / 201012345678
//   and the same with spaces or dashes all become 201012345678.
// Landlines (0 + 9 digits) become 20 + the 9 digits.
// Anything that does not end up 11 or 12 digits keeps its plain digits: we do
// not invent a country code for a number that is not a valid Egyptian one.
export function normalizePhone(phone) {
  const raw = String(phone ?? '').replace(/\D/g, '')
  if (!raw) return ''
  const digits = raw.startsWith('00') ? raw.slice(2) : raw
  if (digits.startsWith(EG_COUNTRY_CODE)) return digits
  const local = digits.startsWith('0') ? digits.slice(1) : digits
  const international = EG_COUNTRY_CODE + local
  if (international.length === 12 || international.length === 11) return international
  return digits
}

export function waLink(phone, text) {
  return `https://wa.me/${normalizePhone(phone)}?text=${encodeURIComponent(text)}`
}
