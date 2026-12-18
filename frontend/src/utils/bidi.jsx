// عزل الأرقام والتواريخ والأوقات جوه الجُمل العربية عشان علامة + والنقطتين والشرطات
// ما تنقلبش. الجملة نفسها بتفضل RTL، والرقم بس هو اللي بيتعزل LTR.
export function Ltr({ children, className }) {
  return <bdi dir="ltr" className={className}>{children}</bdi>
}

// أكواد زي WO-0001 و INV-0001 بتتعزل كوحدة واحدة كمان
const RUN = /[A-Za-z]{1,6}-\d+|\+?\d[\d:.,\-/]*\d|\+?\d/g

// نص فيه أرقام (رقم موبايل، ساعات عمل): بنلف كل رقم لوحده
export function Bidi({ text }) {
  const s = String(text ?? '')
  const parts = []
  let last = 0
  for (const m of s.matchAll(RUN)) {
    if (m.index > last) parts.push(s.slice(last, m.index))
    parts.push(<Ltr key={m.index} className="whitespace-nowrap">{m[0]}</Ltr>)
    last = m.index + m[0].length
  }
  if (last < s.length) parts.push(s.slice(last))
  return <>{parts}</>
}

// رقم لوحده (فلوس، كمية، عداد) بيتعزل LTR جوه جملة عربية
export function Num({ children, className }) {
  return <bdi dir="ltr" className={className}>{children}</bdi>
}

// مبلغ بالجنيه: الرقم + EGP كوحدة واحدة ما تتقلبش
export function Money({ value, currency = 'EGP', className }) {
  return <bdi dir="ltr" className={className}>{Number(value || 0).toLocaleString()} {currency}</bdi>
}
