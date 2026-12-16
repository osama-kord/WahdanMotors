import { useEffect, useRef, useState } from 'react'

// بيظهر المحتوى بحركة خفيفة أول ما ييجي على الشاشة، مرة واحدة بس.
// اللي قافلين الحركة من إعدادات الجهاز بيشوفوه على طول.
export default function Reveal({ as: Tag = 'div', delay = 0, className = '', children, ...rest }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(() => (
    typeof window === 'undefined'
    || !('IntersectionObserver' in window)
    || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  ))

  useEffect(() => {
    const el = ref.current
    if (!el || shown) return undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [shown])

  return (
    <Tag
      ref={ref}
      className={`reveal ${shown ? 'is-shown' : ''} ${className}`}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      {...rest}
    >
      {children}
    </Tag>
  )
}
