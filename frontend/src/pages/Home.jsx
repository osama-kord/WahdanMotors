import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { money } from '../utils/money'
import { loadSiteInfo, pick, pickItem } from '../utils/siteInfo'
import { DEFAULT_WA_MESSAGE, waLink } from '../utils/whatsapp'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import {
  faScrewdriverWrench,
  faBolt,
  faAward,
  faHeadset,
  faTags,
  faArrowRight,
  faArrowLeft,
  faCheck,
  faShieldHalved,
  faStar,
  faPhone,
  faGear,
  faCar,
  faOilCan,
  faBrush,
  faWrench,
  faCarBattery,
  faQuoteLeft,
  faCheckCircle,
} from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import api from '../api/client'
import Gallery from '../components/Gallery'
import workshopHero from '../assets/workshop-hero.jpg'
import diagnosticsImg from '../assets/diagnostics.jpg'

/* ── Scroll-reveal hook ── */
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal')
    const obs = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && e.target.classList.add('visible')),
      { threshold: 0.12 }
    )
    els.forEach((el) => obs.observe(el))
    return () => obs.disconnect()
  })
}

/* ── Animated counter ── */
function Counter({ to, suffix = '' }) {
  const [val, setVal] = useState(0)
  const ref = useRef(null)
  useEffect(() => {
    const obs = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      obs.disconnect()
      let start = 0
      const step = Math.ceil(to / 60)
      const id = setInterval(() => {
        start = Math.min(start + step, to)
        setVal(start)
        if (start >= to) clearInterval(id)
      }, 20)
    }, { threshold: 0.5 })
    if (ref.current) obs.observe(ref.current)
    return () => obs.disconnect()
  }, [to])
  return <span ref={ref}>{val}{suffix}</span>
}

export default function Home() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [site, setSite] = useState(null)

  useEffect(() => {
    let alive = true
    loadSiteInfo(isAr ? 'ar' : 'en').then((data) => {
      if (alive) setSite(data)
    })
    return () => { alive = false }
  }, [isAr])

  const content = site?.content || {}
  const waHref = waLink(site?.whatsapp, DEFAULT_WA_MESSAGE)
  const [services, setServices] = useState([])
  useReveal()

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  const whyStyle = [
    { icon: faBolt, color: 'from-amber-400 to-amber-600' },
    { icon: faAward, color: 'from-blue-400 to-blue-600' },
    { icon: faHeadset, color: 'from-green-400 to-green-600' },
    { icon: faTags, color: 'from-red-400 to-red-600' },
    { icon: faShieldHalved, color: 'from-slate-400 to-slate-600' },
    { icon: faStar, color: 'from-purple-400 to-purple-600' },
  ]
  const features = (content.why_cards || []).map((c, i) => ({
    ...whyStyle[i % whyStyle.length],
    title: pick(c, 'title', isAr),
    desc: pick(c, 'desc', isAr),
  }))
  const trustItems = (content.trust_items || []).map((x) => pickItem(x, isAr))
  const stripItems = content.strip_items || []
  const stripIcons = [faPhone, faCheckCircle, faScrewdriverWrench, faCar]
  const spotlightBullets = (content.spotlight_bullets || []).map((x) => pickItem(x, isAr))
  const heroBadge = pick(content, 'hero_badge', isAr)
  const heroTitle = pick(content, 'hero_title', isAr)
  const heroHighlight = pick(content, 'hero_highlight', isAr)
  const spotlightTitle = pick(content, 'spotlight_title', isAr)

  const serviceIcons = [faOilCan, faWrench, faCarBattery, faBrush, faScrewdriverWrench, faCar]


  const stepIcons = [faPhone, faCar, faScrewdriverWrench, faCheckCircle, faGear, faStar]
  const steps = (content.steps || []).map((x, i) => ({
    n: String(i + 1).padStart(2, '0'),
    icon: stepIcons[i % stepIcons.length],
    text: pickItem(x, isAr),
  }))

  return (
    <div className="overflow-x-hidden">

      {/* ══════════════════ HERO ══════════════════ */}
      <section className="relative min-h-[92vh] flex items-center overflow-hidden bg-slate-950 text-white">
        {/* background — الصورة واضحة، والتعتيم بس ورا النص */}
        <img
          src={workshopHero}
          alt={t('brand')}
          fetchpriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ filter: 'brightness(1.24) contrast(1.06) saturate(1.05)' }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/40 via-slate-950/10 to-slate-950/30" />
        <div className="particles" />

        {/* decorative gear */}
        <FontAwesomeIcon
          icon={faGear}
          className="absolute -right-16 -top-16 text-[260px] text-amber-500/8 animate-spin-slow hidden lg:block"
        />
        <FontAwesomeIcon
          icon={faGear}
          className="absolute -left-10 bottom-10 text-[180px] text-amber-500/5 animate-spin-slow hidden lg:block"
          style={{ animationDirection: 'reverse' }}
        />

        <div className="relative mx-auto w-full max-w-6xl px-4 py-24 lg:py-32">
          <div className="relative max-w-3xl">
            {/* هالة خفيفة ورا النص لوحده، مش على الصورة كلها */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-6 -inset-y-10 rounded-[3rem] bg-slate-950/65 blur-3xl sm:-inset-x-12 sm:-inset-y-12 sm:bg-slate-950/60"
            />
            <div className="relative">
            {/* badge */}
            {heroBadge && (
              <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/15 px-4 py-1.5 text-sm font-bold text-amber-300 backdrop-blur-sm mb-6">
                <FontAwesomeIcon icon={faShieldHalved} />
                {heroBadge}
              </span>
            )}

            {/* headline */}
            <h1 className="animate-fade-up-delay-1 text-4xl font-black leading-tight md:text-6xl lg:text-7xl mb-6 [text-shadow:0_2px_24px_rgba(2,6,23,0.6)]">
              {heroTitle}
              {heroHighlight && (
                <>
                  {' '}
                  <span className="text-gradient">{heroHighlight}</span>
                </>
              )}
            </h1>

            <p className="animate-fade-up-delay-2 max-w-xl text-lg text-slate-200 leading-relaxed mb-8 [text-shadow:0_1px_14px_rgba(2,6,23,0.65)]">
              {pick(content, 'hero_subtitle', isAr)}
            </p>

            {/* CTAs */}
            <div className="animate-fade-up-delay-3 flex flex-wrap gap-4">
              <Link
                to="/booking"
                className="animate-pulse-glow group flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-700 to-orange-800 px-8 py-4 text-lg font-black text-white shadow-2xl shadow-orange-700/30 transition-all hover:scale-105 hover:shadow-orange-700/50"
              >
                <FontAwesomeIcon icon={faScrewdriverWrench} className="transition group-hover:rotate-12" />
                {t('landing.ctaPrimary')}
              </Link>
              <Link
                to="/services"
                className="flex items-center gap-2 rounded-2xl border-2 border-white/20 bg-white/5 px-8 py-4 text-lg font-bold text-white backdrop-blur-sm transition-all hover:scale-105 hover:bg-white/10 hover:border-white/40"
              >
                {t('landing.ctaSecondary')}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>

            {/* trust badges */}
            <div className="animate-fade-up-delay-4 mt-10 flex flex-wrap gap-4">
              {trustItems.map((b) => (
                <span key={b} className="flex items-center gap-1.5 text-sm text-slate-300">
                  <FontAwesomeIcon icon={faCheck} className="text-amber-400" />
                  {b}
                </span>
              ))}
            </div>
            </div>
          </div>
        </div>

        {/* scroll indicator */}
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 opacity-50">
          <div className="h-10 w-6 rounded-full border-2 border-white/40 flex items-start justify-center pt-1.5">
            <div className="h-2 w-1 rounded-full bg-white animate-bounce" />
          </div>
        </div>
      </section>

      {/* ══════════════════ STATS ══════════════════ */}
      {stripItems.length > 0 && (
        <section className="relative z-10 mx-auto max-w-6xl px-4">
          <div className="-mt-10 grid grid-cols-1 gap-4 rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-2xl backdrop-blur sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/95">
            {stripItems.map((x, i) => (
              <div key={x.ar} className="reveal flex flex-col items-center gap-2 text-center">
                <FontAwesomeIcon icon={stripIcons[i % stripIcons.length]} className="text-2xl text-amber-500" />
                <div className="text-sm font-bold text-slate-700 dark:text-slate-200">{pickItem(x, isAr)}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ══════════════════ WHY US ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="mb-14 text-center reveal">
          <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
            {isAr ? 'مميزاتنا' : 'Our Advantages'}
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white md:text-4xl">{isAr ? 'ليه تختار وهدان موتورز؟' : 'Why choose Wahdan Motors?'}</h2>
          <p className="mt-3 text-slate-500 dark:text-slate-400 max-w-xl mx-auto">{isAr ? 'خدمة واضحة وأسعار معروفة قبل ما نبدأ' : 'Clear service and prices you know before we start'}</p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => (
            <div
              key={f.title}
              className="reveal card-shine group rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-sm transition-all duration-500 hover:-translate-y-2 hover:border-transparent hover:shadow-2xl dark:border-slate-800 dark:bg-slate-900"
              style={{ transitionDelay: `${i * 80}ms` }}
            >
              <div className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br ${f.color} text-white text-2xl shadow-lg transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6`}>
                <FontAwesomeIcon icon={f.icon} />
              </div>
              <div className="mb-2 text-lg font-black text-slate-800 dark:text-slate-100">{f.title}</div>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════ HOW IT WORKS ══════════════════ */}
      <section className="bg-slate-50 dark:bg-slate-900/50 py-24">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-14 text-center reveal">
            <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
              {isAr ? 'خطوات بسيطة' : 'Simple Steps'}
            </span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white md:text-4xl">
              {isAr ? 'ازاي بيشتغل معنا؟' : 'How Does It Work?'}
            </h2>
          </div>

          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <div key={s.n} className="reveal relative text-center" style={{ transitionDelay: `${i * 100}ms` }}>
                {/* connector line */}
                {i < steps.length - 1 && (
                  <div className="absolute top-8 start-[60%] hidden h-0.5 w-[80%] bg-gradient-to-r from-amber-300 to-amber-100 dark:from-amber-700 dark:to-transparent lg:block" />
                )}
                <div className="relative mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border-4 border-amber-200 bg-white shadow-lg dark:border-amber-800 dark:bg-slate-900">
                  <FontAwesomeIcon icon={s.icon} className="text-amber-500 text-xl" />
                  <span className="absolute -top-2 -end-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-[10px] font-black text-slate-950">
                    {s.n}
                  </span>
                </div>
                <p className="font-bold text-slate-800 dark:text-slate-100">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ══════════════════ DIAGNOSTICS SPOTLIGHT ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="grid items-center gap-10 overflow-hidden rounded-3xl border border-slate-200 bg-white p-8 shadow-xl md:grid-cols-2 md:p-12 dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-hidden rounded-2xl shadow-xl reveal animate-slide-left">
            <img
              src={diagnosticsImg}
              alt={spotlightTitle}
              loading="lazy"
              className="h-80 w-full object-cover transition duration-700 hover:scale-105"
            />
          </div>
          <div className="space-y-5 reveal animate-slide-right">
            <h2 className="text-2xl font-black text-slate-900 md:text-3xl dark:text-white">
              {spotlightTitle}
            </h2>
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              {pick(content, 'spotlight_text', isAr)}
            </p>
            <ul className="space-y-2">
              {spotlightBullets.map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <FontAwesomeIcon icon={faCheckCircle} className="text-amber-500 flex-shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              to="/booking"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-orange-700 to-orange-800 px-6 py-3 font-bold text-white shadow-lg shadow-amber-200 transition hover:scale-105 hover:shadow-amber-400/50 dark:shadow-amber-900/30"
            >
              {t('landing.ctaPrimary')}
              <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
            </Link>
          </div>
        </div>
      </section>

      {/* ══════════════════ SERVICES PREVIEW ══════════════════ */}
      {services.length > 0 && (
        <section className="bg-slate-50 dark:bg-slate-900/50 py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="mb-14 text-center reveal">
              <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
                {isAr ? 'خدماتنا' : 'Our Services'}
              </span>
              <h2 className="text-3xl font-black text-slate-900 dark:text-white md:text-4xl">
                {t('landing.servicesPreviewTitle')}
              </h2>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {services.slice(0, 6).map((s, idx) => (
                <div
                  key={s.id}
                  style={{ animationDelay: `${idx * 70}ms` }}
                  className="reveal card-shine group flex flex-col rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition-all duration-300 hover:-translate-y-2 hover:border-amber-200 hover:shadow-2xl dark:border-slate-800 dark:bg-slate-900 dark:hover:border-amber-700"
                >
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 text-xl shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                    <FontAwesomeIcon icon={serviceIcons[idx % serviceIcons.length]} />
                  </div>
                  <h3 className="text-lg font-black text-slate-800 dark:text-slate-100 mb-2">
                    {isAr ? s.name_ar : s.name_en || s.name_ar}
                  </h3>
                  <p className="flex-1 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                    {isAr ? s.description_ar : s.description_en || s.description_ar}
                  </p>
                  {s.price && (
                    <div className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-sm font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 w-fit">
                      {money(s.price)} {isAr ? 'ج.م' : 'EGP'}
                    </div>
                  )}
                  <Link
                    to={`/booking?service=${s.id}`}
                    className="mt-5 inline-flex min-h-11 items-center gap-2 font-bold text-orange-700 transition-all hover:gap-3 dark:text-amber-400"
                  >
                    {t('services.book')}
                    <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} className="text-xs" />
                  </Link>
                </div>
              ))}
            </div>
            <div className="mt-10 text-center">
              <Link
                to="/services"
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-amber-400 px-8 py-3 font-bold text-orange-700 transition hover:bg-orange-700 hover:text-white dark:text-amber-400 dark:border-amber-600 dark:hover:border-amber-500"
              >
                {isAr ? 'شوف كل الخدمات' : 'View All Services'}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════ GALLERY: بتظهر بس لما يبقى فيه صور أو فيديوهات ══════════════════ */}
      <Gallery framed />

      {/* ══════════════════ CTA BANNER ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-orange-700 via-orange-700 to-orange-800 p-10 text-center text-white shadow-2xl shadow-amber-200 dark:shadow-amber-900/30 md:p-16">
          {/* decorative */}
          <FontAwesomeIcon icon={faGear} className="absolute -right-8 -top-8 text-[160px] text-white/10 animate-spin-slow" />
          <FontAwesomeIcon icon={faWrench} className="absolute -left-6 -bottom-6 text-[120px] text-white/10 animate-wrench" />

          <div className="relative">
            <FontAwesomeIcon icon={faCar} className="text-5xl mb-4 opacity-80 animate-float" />
            <h2 className="text-3xl font-black md:text-5xl mb-3">{isAr ? 'جاهز تحجز ميعاد صيانة؟' : 'Ready to book a service?'}</h2>
            <p className="mx-auto mt-3 max-w-xl text-amber-50/90 text-lg">{isAr ? 'احجز أونلاين وهنأكدلك الميعاد في أقرب وقت.' : 'Book online and we will confirm your appointment soon.'}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link
                to="/booking"
                className="rounded-2xl bg-white px-8 py-4 text-lg font-black text-orange-700 dark:bg-slate-900 dark:text-amber-400 shadow-xl transition hover:scale-105 hover:shadow-2xl"
              >
                {t('landing.ctaPrimary')}
              </Link>
              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-8 py-4 text-lg font-bold text-white backdrop-blur transition hover:scale-105 hover:bg-white/20"
                >
                  <FontAwesomeIcon icon={faWhatsapp} />
                  {isAr ? 'واتساب' : 'WhatsApp'}
                </a>
              )}
            </div>
          </div>
        </div>
      </section>

    </div>
  )
}
