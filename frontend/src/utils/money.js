// Prices are stored as decimals ("850.00"). Show whole pounds as "850" and keep
// a fractional part only when the amount really has one.
export function money(value) {
  const n = Number(value ?? 0)
  if (!Number.isFinite(n)) return '0'
  return Number.isInteger(n)
    ? n.toLocaleString('en-US')
    : n.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

export default money
