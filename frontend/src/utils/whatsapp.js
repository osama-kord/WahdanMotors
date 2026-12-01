export function waLink(phone, text) {
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0')) digits = '20' + digits.slice(1)
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}