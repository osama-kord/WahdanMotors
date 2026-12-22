import { useEffect, useRef, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faStar, faQuoteRight, faChevronLeft, faChevronRight, faPlus } from '@fortawesome/free-solid-svg-icons'
import { faGoogle, faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import { useInView } from '../utils/useInView'
import { FOUNDED_YEAR, cairoNow } from '../utils/siteInfo'
import Reveal from './Reveal'

// أقسام الرئيسية اللي صاحب المركز بيملاها من لوحة التحكم.
// كل قسم بيرجع null لو فاضي، فمفيش أرقام أو آراء من عندنا.
// الاستثناء: سنين الخبرة في «الأرقام»، محسوبة من سنة الافتتاح.

const AR_DIGITS = (n) => String(n).replace(/[0-9]/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])
const txt = (row, base, isAr) => (isAr ? row[`${base}_ar`] : row[`${base}_en`] || row[`${base}_ar`]) || ''

/* ── «إزاي بنشتغل معاك»: الخط بيترسم من جديد كل ما العميل يرجع للقسم ── */
export function StepsTimeline({ steps, isAr }) {
  // enter 0.35: الحركة تبدأ لما الخطوات تبان كويس، وتتصفّر لما القسم يخرج من الشاشة خالص
  const [ref, playing] = useInView({ once: false, enter: 0.35 })
  const n = steps.length
  const LINE_MS = 1800
  const cols = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' }[n] || 'lg:grid-cols-4'
  return (
    <div ref={ref} className={`timeline relative mt-12 ${playing ? 'is-playing' : ''}`}>
      {n <= 4 && (
        <span
          aria-hidden="true"
          className="draw-line pointer-events-none absolute top-7 hidden h-0.5 bg-plate-700 lg:block dark:bg-band"
          style={{ insetInline: `${50 / n}%`, '--dur': `${LINE_MS}ms` }}
        />
      )}
      <ol className={`grid gap-10 sm:grid-cols-2 lg:gap-6 ${cols}`}>
        {steps.map((s, i) => (
          <li key={s} className="relative flex gap-4 lg:flex-col lg:items-center lg:text-center">
            {i < n - 1 && (
              <span
                aria-hidden="true"
                className="draw-line-y absolute -bottom-10 start-7 top-14 w-0.5 bg-plate-700/40 sm:hidden dark:bg-band/40"
                style={{ '--d-sm': `${250 + i * 450}ms` }}
              />
            )}
            <span
              className="step-pop relative z-10 flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-plate-700 bg-white font-display text-2xl font-extrabold text-plate-700 shadow-[0_0_0_6px_#fff] dark:border-band dark:bg-slate-900 dark:text-band dark:shadow-[0_0_0_6px_var(--color-slate-900)]"
              style={{ '--d-sm': `${i * 450}ms`, '--d-lg': `${150 + (n > 1 ? (i * LINE_MS) / (n - 1) : 0)}ms` }}
            >
              {isAr ? AR_DIGITS(i + 1) : i + 1}
            </span>
            <p
              className="step-text pt-3 text-lg font-semibold leading-snug text-slate-900 lg:pt-2 dark:text-white"
              style={{ '--d-sm': `${100 + i * 450}ms`, '--d-lg': `${250 + (n > 1 ? (i * LINE_MS) / (n - 1) : 0)}ms` }}
            >
              {s}
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ── الأرقام: بتعدّ من صفر لحد الرقم، وبتعيد العد كل ما العميل يرجع للقسم ── */
const COUNT_MS = 1600
function CountUp({ value, run, delay = 0 }) {
  const target = Number(value)
  const decimals = String(value).includes('.') ? 1 : 0
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!run || !Number.isFinite(target)) return undefined
    let raf
    const start = performance.now() + delay
    const tick = (now) => {
      const p = Math.max(0, Math.min(1, (now - start) / COUNT_MS))
      setShown(target * (1 - (1 - p) ** 3))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [run, target, delay])
  // لما القسم يخرج من الشاشة الرقم بيرجع صفر، فيعدّ من الأول لما يرجع
  const v = run ? shown : 0
  return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
}

export function StatsBand({ stats: ownerStats, isAr }) {
  // زي «إزاي بنشتغل»: بتتعاد لما القسم يخرج من الشاشة خالص ويرجع
  const [ref, inView, reduce] = useInView({ once: false, enter: 0.4 })
  const years = Number(cairoNow().date.slice(0, 4)) - FOUNDED_YEAR
  const stats = [
    { value: String(years), suffix: '', label_ar: 'سنة خبرة', label_en: 'Years of experience' },
    ...(ownerStats || []),
  ]
  // لحد 5 أرقام: سنين الخبرة + 4 من لوحة التحكم
  const cols = {
    1: '', 2: 'grid-cols-2', 3: 'sm:grid-cols-3', 4: 'grid-cols-2 lg:grid-cols-4',
    5: 'grid-cols-2 lg:grid-cols-5 max-lg:[&>:first-child]:col-span-2',
  }[stats.length]
  return (
    <section className="bg-slate-950 text-white">
      <h2 className="mx-auto max-w-6xl px-4 pt-12 text-center text-2xl font-extrabold leading-snug sm:pt-16 md:text-3xl">
        {isAr ? `من سنة ${FOUNDED_YEAR} وإحنا في خدمة عربيتك` : `Taking care of your car since ${FOUNDED_YEAR}`}
      </h2>
      <div ref={ref} className={`stats-band mx-auto grid max-w-6xl gap-y-2 px-4 pb-10 pt-4 sm:pb-14 sm:pt-6 ${cols} ${inView ? 'is-playing' : ''}`}>
        {stats.map((s, i) => (
          <div key={`${s.value}-${i}`} className="flex flex-col items-center gap-2 px-2 py-5 text-center sm:px-4 sm:py-6">
            <p className="font-display text-4xl font-extrabold tabular sm:text-5xl md:text-6xl" dir="ltr">
              {reduce ? Number(s.value).toLocaleString('en-US') : <CountUp value={s.value} run={inView} delay={i * 150} />}
              {s.suffix && <span className="stat-suffix inline-block text-band" style={{ '--d': `${i * 150 + COUNT_MS - 200}ms` }}>{s.suffix}</span>}
            </p>
            <span aria-hidden="true" className="stat-bar h-0.5 w-12 rounded-full bg-band" style={{ '--d': `${i * 150}ms` }} />
            <p className="text-sm font-semibold text-slate-300 sm:text-base">{isAr ? s.label_ar : s.label_en || s.label_ar}</p>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ── آراء العملاء: شريط بيتحرك لوحده ── */
function usePerView() {
  const get = () => (typeof window === 'undefined' ? 1 : window.matchMedia('(min-width: 1024px)').matches ? 3 : window.matchMedia('(min-width: 768px)').matches ? 2 : 1)
  const [n, setN] = useState(get)
  useEffect(() => {
    const on = () => setN(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return n
}

function Stars({ rating }) {
  const r = Number(rating)
  if (!r) return null
  return (
    <p className="flex gap-0.5 text-amber-400" role="img" aria-label={`${r}/5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <FontAwesomeIcon key={i} icon={faStar} className={i < r ? '' : 'text-slate-200 dark:text-slate-700'} />
      ))}
    </p>
  )
}

function ReviewCard({ r, isAr }) {
  const name = r.name || ''
  return (
    <figure className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between gap-3">
        <Stars rating={r.rating} />
        <FontAwesomeIcon icon={faQuoteRight} className="text-2xl text-signal-500/25 dark:text-band/30" />
      </div>
      <blockquote className="mt-4 flex-1 whitespace-pre-line leading-relaxed text-slate-700 dark:text-slate-200">{txt(r, 'text', isAr)}</blockquote>
      <figcaption className="mt-5 flex items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-plate-700 font-bold text-white dark:bg-band dark:text-slate-950" aria-hidden="true">
          {name.trim().charAt(0)}
        </span>
        <span>
          <span className="block font-bold text-slate-900 dark:text-white">{name}</span>
          {r.car && <span className="block text-sm text-slate-500 dark:text-slate-400">{r.car}</span>}
        </span>
      </figcaption>
    </figure>
  )
}

export function Testimonials({ items, reviewsUrl, isAr }) {
  const perView = usePerView()
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [ref, inView, reduce] = useInView({ once: false })
  const touchX = useRef(null)
  const list = items || []
  const pages = Math.max(1, list.length - perView + 1)
  const slider = list.length > perView
  const at = Math.min(index, pages - 1)

  useEffect(() => {
    if (!slider || paused || !inView || reduce) return undefined
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') setIndex((i) => (Math.min(i, pages - 1) + 1) % pages)
    }, 5500)
    return () => clearInterval(id)
  }, [slider, paused, inView, reduce, pages])

  if (!list.length && !reviewsUrl) return null
  const go = (i) => setIndex((i + pages) % pages)
  const dir = isAr ? 1 : -1
  const PrevIcon = isAr ? faChevronRight : faChevronLeft
  const NextIcon = isAr ? faChevronLeft : faChevronRight
  const googleBtn = reviewsUrl && (
    <a href={reviewsUrl} target="_blank" rel="noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
      <FontAwesomeIcon icon={faGoogle} className="text-[#4285F4]" />
      {isAr ? 'شوف تقييماتنا على جوجل' : 'See our Google reviews'}
    </a>
  )

  return (
    <section className="bg-slate-50 py-20 dark:bg-slate-950 lg:py-24">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">{isAr ? 'عملاءنا بيقولوا إيه' : 'What our customers say'}</h2>
            {list.length > 0 && <p className="mt-3 text-slate-600 dark:text-slate-300">{isAr ? 'من تقييمات ورسايل عملاء المركز.' : 'From reviews and messages from our customers.'}</p>}
          </div>
          {googleBtn}
        </Reveal>

        {list.length > 0 && (
          <Reveal delay={100}>
            <div
              ref={ref}
              className="mt-8 touch-pan-y overflow-hidden"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocusCapture={() => setPaused(true)}
              onBlurCapture={() => setPaused(false)}
              onTouchStart={(e) => { touchX.current = e.touches[0].clientX; setPaused(true) }}
              onTouchEnd={(e) => {
                const dx = e.changedTouches[0].clientX - (touchX.current ?? e.changedTouches[0].clientX)
                if (Math.abs(dx) > 40) go(at + (dx > 0 ? 1 : -1) * (isAr ? 1 : -1))
                touchX.current = null
              }}
              aria-roledescription={slider ? 'carousel' : undefined}
            >
              <ul
                className="flex transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]"
                style={{ transform: `translateX(${dir * at * (100 / perView)}%)` }}
              >
                {list.map((r, i) => (
                  <li
                    key={`${r.name}-${i}`}
                    className="w-full shrink-0 px-2 md:w-1/2 lg:w-1/3"
                    aria-hidden={slider && (i < at || i >= at + perView) ? 'true' : undefined}
                    inert={slider && (i < at || i >= at + perView) ? true : undefined}
                  >
                    <ReviewCard r={r} isAr={isAr} />
                  </li>
                ))}
              </ul>
            </div>
            {slider && (
              <div className="mt-6 flex items-center justify-center gap-4">
                <button type="button" onClick={() => go(at - 1)} aria-label={isAr ? 'الرأي اللي قبله' : 'Previous review'}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <FontAwesomeIcon icon={PrevIcon} />
                </button>
                <div className="flex">
                  {Array.from({ length: pages }, (_, i) => (
                    <button key={i} type="button" onClick={() => go(i)} aria-label={`${i + 1}`} aria-current={i === at ? 'true' : undefined}
                      className="flex h-11 min-w-[24px] items-center justify-center px-1">
                      <span className={`block h-2 rounded-full transition-all ${i === at ? 'w-6 bg-signal-500 dark:bg-band' : 'w-2 bg-slate-300 dark:bg-slate-700'}`} />
                    </button>
                  ))}
                </div>
                <button type="button" onClick={() => go(at + 1)} aria-label={isAr ? 'الرأي اللي بعده' : 'Next review'}
                  className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                  <FontAwesomeIcon icon={NextIcon} />
                </button>
              </div>
            )}
          </Reveal>
        )}
      </div>
    </section>
  )
}

/* ── الماركات: شريط بيلف لوحده ── */
export function BrandsMarquee({ brands, isAr }) {
  const names = (brands || []).map((b) => b.name).filter(Boolean)
  if (!names.length) return null
  const moving = names.length >= 5
  const item = (n, i, hidden) => (
    <li key={`${hidden ? 'b' : 'a'}-${i}`} aria-hidden={hidden || undefined}
      className="shrink-0 px-6 font-display text-xl font-extrabold text-slate-400 transition-colors hover:text-slate-900 md:px-9 md:text-2xl dark:text-slate-500 dark:hover:text-white">
      {n}
    </li>
  )
  return (
    <section className="border-b border-slate-200 bg-white py-8 dark:border-slate-800 dark:bg-slate-900">
      <p className="mb-5 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
        {isAr ? 'ماركات بنشتغل عليها' : 'Makes we service'}
      </p>
      {moving ? (
        <div className="marquee overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]">
          <ul className="marquee-track flex w-max" style={{ '--marquee-dur': `${Math.max(20, names.length * 4)}s` }}>
            {names.map((n, i) => item(n, i, false))}
            {names.map((n, i) => item(n, i, true))}
          </ul>
        </div>
      ) : (
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-y-3 px-4">
          {names.map((n, i) => item(n, i, false))}
        </ul>
      )}
    </section>
  )
}

/* ── الأسئلة الشائعة ── */
export function Faq({ faqs, isAr, waHref }) {
  if (!faqs?.length) return null
  return (
    <section className="mx-auto max-w-3xl px-4 py-20 lg:py-24">
      <Reveal as="h2" className="text-center text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
        {isAr ? 'أسئلة بتتسأل كتير' : 'Frequently asked questions'}
      </Reveal>
      <div className="mt-10 grid gap-3">
        {faqs.map((f, i) => (
          <Reveal key={`${f.q_ar}-${i}`} delay={Math.min(i, 5) * 60}>
            <details className="faq group rounded-xl border border-slate-200 bg-white open:border-signal-500/40 open:shadow-[0_16px_40px_-28px_rgba(14,15,18,0.4)] dark:border-slate-800 dark:bg-slate-900 dark:open:border-band/40">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-start text-lg font-bold text-slate-900 dark:text-white [&::-webkit-details-marker]:hidden">
                {txt(f, 'q', isAr)}
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition-transform duration-300 group-open:rotate-45 group-open:bg-signal-500 group-open:text-white dark:bg-slate-800 dark:text-slate-300 dark:group-open:bg-band dark:group-open:text-slate-950">
                  <FontAwesomeIcon icon={faPlus} className="text-sm" />
                </span>
              </summary>
              <p className="faq-answer whitespace-pre-line px-5 pb-5 leading-relaxed text-slate-600 dark:text-slate-300">
                {isAr ? f.a_ar : (f.q_en && f.a_en) || f.a_ar}
              </p>
            </details>
          </Reveal>
        ))}
      </div>
      {waHref && (
        <p className="mt-8 text-center text-slate-600 dark:text-slate-300">
          {isAr ? 'لسه عندك سؤال؟' : 'Still have a question?'}{' '}
          <a href={waHref} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-bold text-plate-700 hover:underline dark:text-band">
            <FontAwesomeIcon icon={faWhatsapp} />
            {isAr ? 'اسألنا على واتساب' : 'Ask us on WhatsApp'}
          </a>
        </p>
      )}
    </section>
  )
}
