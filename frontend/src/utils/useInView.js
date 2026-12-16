import { useEffect, useState } from 'react'

const reducedMotion = () =>
  typeof window === 'undefined'
  || !('IntersectionObserver' in window)
  || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

// هل العنصر ظاهر على الشاشة؟
// once: يفضل true بعد أول مرة. من غيرها بيرجع false لما العنصر يخرج من الشاشة خالص،
// فالحركة تتعاد لما العميل يرجعله (مش مع أي سكرول صغير وهو لسه ظاهر).
// enter: قد إيه من العنصر لازم يبان عشان نعتبره ظهر (0 لـ 1).
// الـ ref هنا callback، فبيشتغل حتى لو العنصر اترسم متأخر (بعد ما البيانات توصل).
export function useInView({ once = true, enter = 0 } = {}) {
  const [el, setEl] = useState(null)
  const [reduce] = useState(reducedMotion)
  const [inView, setInView] = useState(reduce)

  useEffect(() => {
    if (!el || reduce) return undefined
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= enter) {
          setInView(true)
          if (once) io.disconnect()
        } else if (!entry.isIntersecting && !once) {
          setInView(false)
        }
      },
      { threshold: enter > 0 ? [0, enter] : 0, rootMargin: once ? '0px 0px -8% 0px' : '0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [el, once, enter, reduce])

  return [setEl, inView, reduce]
}
