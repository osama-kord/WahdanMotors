// عزل الأرقام والتواريخ والأوقات جوه الجُمل العربية عشان علامة + والنقطتين والشرطات
// ما تنقلبش. الجملة نفسها بتفضل RTL، والرقم بس هو اللي بيتعزل LTR.
export function Ltr({ children, className }) {
  return <bdi dir="ltr" className={className}>{children}</bdi>
}

const RUN = /\+?\d[\d:.,\-/]*\d|\+?\d/g

// نص فيه أرقام (رقم موبايل، ساعات عمل): بنلف كل رقم لوحده
export function Bidi({ text }) {
  const s = String(text ?? '')
  const parts = []
  let last = 0
  for (const m of s.matchAll(RUN)) {
    if (m.index > last) parts.push(s.slice(last, m.index))
    parts.push(<Ltr key={m.index}>{m[0]}</Ltr>)
    last = m.index + m[0].length
  }
  if (last < s.length) parts.push(s.slice(last))
  return <>{parts}</>
}
