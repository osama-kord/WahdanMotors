import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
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
  const [services, setServices] = useState([])
  useReveal()

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  const features = [
    { icon: faBolt,     color: 'from-amber-400 to-amber-600',  title: t('landing.whyFast'),    desc: t('landing.whyFastDesc') },
    { icon: faAward,    color: 'from-blue-400 to-blue-600',    title: t('landing.whyQuality'), desc: t('landing.whyQualityDesc') },
    { icon: faHeadset,  color: 'from-green-400 to-green-600',  title: t('landing.whySupport'), desc: t('landing.whySupportDesc') },
    { icon: faTags,     color: 'from-red-400 to-red-600',      title: t('landing.whyPrice'),   desc: t('landing.whyPriceDesc') },
  ]

  const serviceIcons = [faOilCan, faWrench, faCarBattery, faBrush, faScrewdriverWrench, faCar]

  const testimonials = [
    { name: 'محمد السيد',  car: 'تويوتا كورولا',  text: 'خدمة ممتازة وسريعة، الورشة نظيفة والأسعار كويسة جداً. هرجع تاني أكيد!', stars: 5 },
    { name: 'أحمد عبدالله', car: 'هيونداي إلنترا', text: 'صيانة احترافية وفريق متخصص. مشكلة الكاربوريتور اتحلت في نفس اليوم!',  stars: 5 },
    { name: 'عمر حسين',    car: 'كيا سيراتو',    text: 'بقالي 3 سنين بجيب عربيتي هنا. أمانة في الشغل وسعر عادل. الله ينور!',    stars: 5 },
  ]

  const steps = [
    { n: '01', icon: faPhone,             ar: 'احجز أونلاين أو اتصل بينا',     en: 'Book online or call us' },
    { n: '02', icon: faCar,               ar: 'وصّل سيارتك للورشة',              en: 'Bring your car in' },
    { n: '03', icon: faScrewdriverWrench, ar: 'فريقنا يفحص ويصلح',              en: 'Our team inspects & fixes' },
    { n: '04', icon: faCheckCircle,       ar: 'استلم سيارتك وانت مبسوط',       en: 'Pick up your happy car' },
  ]

  return (
    <div className="overflow-x-hidden">

      {/* ══════════════════ HERO ══════════════════ */}
      <section className="relative min-h-[92vh] flex items-center overflow-hidden bg-slate-950 text-white">
        {/* background */}
        <img
          src={workshopHero}
          alt={t('brand')}
          className="absolute inset-0 h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-slate-950/70 to-amber-950/60" />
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
          <div className="max-w-3xl">
            {/* badge */}
            <span className="animate-fade-up inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/15 px-4 py-1.5 text-sm font-bold text-amber-300 backdrop-blur-sm mb-6">
              <FontAwesomeIcon icon={faShieldHalved} />
              {t('landing.badge')}
            </span>

            {/* headline */}
            <h1 className="animate-fade-up-delay-1 text-4xl font-black leading-tight md:text-6xl lg:text-7xl mb-6">
              {isAr ? (
                <>
                  سيارتك تستاهل{' '}
                  <span className="text-gradient">أفضل رعاية</span>
                </>
              ) : (
                <>
                  Your Car Deserves{' '}
                  <span className="text-gradient">The Best Care</span>
                </>
              )}
            </h1>

            <p className="animate-fade-up-delay-2 max-w-xl text-lg text-slate-300 leading-relaxed mb-8">
              {t('landing.heroSubtitle')}
            </p>

            {/* CTAs */}
            <div className="animate-fade-up-delay-3 flex flex-wrap gap-4">
              <Link
                to="/booking"
                className="animate-pulse-glow group flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 px-8 py-4 text-lg font-black text-white shadow-2xl shadow-amber-500/30 transition-all hover:scale-105 hover:shadow-amber-500/50"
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
              {[t('landing.trustFree'), t('landing.trustCertified'), t('landing.trustSameDay')].map((b) => (
                <span key={b} className="flex items-center gap-1.5 text-sm text-slate-300">
                  <FontAwesomeIcon icon={faCheck} className="text-amber-400" />
                  {b}
                </span>
              ))}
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
      <section className="relative z-10 mx-auto max-w-6xl px-4">
        <div className="-mt-10 grid grid-cols-3 gap-4 rounded-3xl border border-slate-200 bg-white/95 p-6 shadow-2xl backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
          {[
            { value: services.length || 20, suffix: '+', label: t('landing.statServices') },
            { value: 1000,                  suffix: '+', label: t('landing.statCustomers') },
            { value: 15,                    suffix: '+', label: t('landing.statExperience') },
          ].map((s) => (
            <div key={s.label} className="reveal text-center">
              <div className="text-3xl font-black text-amber-500 md:text-4xl animate-count-up">
                <Counter to={s.value} suffix={s.suffix} />
              </div>
              <div className="mt-1 text-sm font-medium text-slate-600 dark:text-slate-400">{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════ WHY US ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="mb-14 text-center reveal">
          <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
            {isAr ? 'مميزاتنا' : 'Our Advantages'}
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white md:text-4xl">{t('landing.whyTitle')}</h2>
          <p className="mt-3 text-slate-500 dark:text-slate-400 max-w-xl mx-auto">{t('landing.whySubtitle')}</p>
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
                  <span className="absolute -top-2 -end-2 flex h-6 w-6 items-center justify-center rounded-full bg-amber-500 text-[10px] font-black text-white">
                    {s.n}
                  </span>
                </div>
                <p className="font-bold text-slate-800 dark:text-slate-100">{isAr ? s.ar : s.en}</p>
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
              alt={t('landing.whyQuality')}
              className="h-80 w-full object-cover transition duration-700 hover:scale-105"
            />
          </div>
          <div className="space-y-5 reveal animate-slide-right">
            <span className="inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/50 dark:text-amber-300">
              <FontAwesomeIcon icon={faShieldHalved} />
              {t('landing.badge')}
            </span>
            <h2 className="text-2xl font-black text-slate-900 md:text-3xl dark:text-white">
              {isAr ? 'تشخيص دقيق بأحدث الأجهزة' : 'Precision Diagnostics with Latest Equipment'}
            </h2>
            <p className="leading-relaxed text-slate-600 dark:text-slate-300">
              {t('landing.whyQualityDesc')}
            </p>
            <ul className="space-y-2">
              {(isAr
                ? ['كمبيوتر تشخيص متطور', 'قطع غيار أصلية 100%', 'ضمان على كل إصلاح']
                : ['Advanced diagnostic computer', '100% genuine spare parts', 'Warranty on every repair']
              ).map((item) => (
                <li key={item} className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  <FontAwesomeIcon icon={faCheckCircle} className="text-amber-500 flex-shrink-0" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              to="/booking"
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 px-6 py-3 font-bold text-white shadow-lg shadow-amber-200 transition hover:scale-105 hover:shadow-amber-400/50 dark:shadow-amber-900/30"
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
                  <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white text-xl shadow-md transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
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
                      {s.price} {isAr ? 'ج.م' : 'EGP'}
                    </div>
                  )}
                  <Link
                    to={`/booking?service=${s.id}`}
                    className="mt-5 inline-flex items-center gap-2 font-bold text-amber-600 transition-all hover:gap-3 dark:text-amber-400"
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
                className="inline-flex items-center gap-2 rounded-2xl border-2 border-amber-400 px-8 py-3 font-bold text-amber-600 transition hover:bg-amber-500 hover:text-white dark:text-amber-400 dark:border-amber-600 dark:hover:border-amber-500"
              >
                {isAr ? 'شوف كل الخدمات' : 'View All Services'}
                <FontAwesomeIcon icon={isAr ? faArrowLeft : faArrowRight} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* ══════════════════ TESTIMONIALS ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="mb-14 text-center reveal">
          <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
            {isAr ? 'آراء عملاؤنا' : 'Customer Reviews'}
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white md:text-4xl">
            {isAr ? 'بيقولوا عنا إيه؟' : 'What Our Customers Say'}
          </h2>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {testimonials.map((r, i) => (
            <div
              key={r.name}
              className="reveal card-shine rounded-3xl border border-slate-200 bg-white p-7 shadow-sm transition-all hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900"
              style={{ transitionDelay: `${i * 90}ms` }}
            >
              <FontAwesomeIcon icon={faQuoteLeft} className="text-amber-300 text-3xl mb-4 opacity-60" />
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-5 text-sm">"{r.text}"</p>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-amber-600 text-white font-black text-sm">
                  {r.name[0]}
                </div>
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 text-sm">{r.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{r.car}</div>
                </div>
                <div className="ms-auto flex gap-0.5">
                  {Array.from({ length: r.stars }).map((_, j) => (
                    <FontAwesomeIcon key={j} icon={faStar} className="text-amber-400 text-xs" />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ══════════════════ GALLERY ══════════════════ */}
      <section className="bg-slate-50 dark:bg-slate-900/50 py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-10 text-center reveal">
            <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
              {isAr ? 'أعمالنا' : 'Our Work'}
            </span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white">
              {isAr ? 'من داخل الورشة' : 'From Inside the Workshop'}
            </h2>
          </div>
          <Gallery />
        </div>
      </section>

      {/* ══════════════════ CTA BANNER ══════════════════ */}
      <section className="mx-auto max-w-6xl px-4 py-24">
        <div className="reveal relative overflow-hidden rounded-3xl bg-gradient-to-br from-amber-500 via-amber-500 to-orange-600 p-10 text-center text-white shadow-2xl shadow-amber-200 dark:shadow-amber-900/30 md:p-16">
          {/* decorative */}
          <FontAwesomeIcon icon={faGear} className="absolute -right-8 -top-8 text-[160px] text-white/10 animate-spin-slow" />
          <FontAwesomeIcon icon={faWrench} className="absolute -left-6 -bottom-6 text-[120px] text-white/10 animate-wrench" />

          <div className="relative">
            <FontAwesomeIcon icon={faCar} className="text-5xl mb-4 opacity-80 animate-float" />
            <h2 className="text-3xl font-black md:text-5xl mb-3">{t('landing.ctaBannerTitle')}</h2>
            <p className="mx-auto mt-3 max-w-xl text-amber-50/90 text-lg">{t('landing.ctaBannerSubtitle')}</p>
            <div className="mt-8 flex flex-wrap justify-center gap-4">
              <Link
                to="/booking"
                className="rounded-2xl bg-white px-8 py-4 text-lg font-black text-amber-600 shadow-xl transition hover:scale-105 hover:shadow-2xl"
              >
                {t('landing.ctaPrimary')}
              </Link>
              <a
                href="https://wa.me/201000000000"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-2xl border-2 border-white/40 bg-white/10 px-8 py-4 text-lg font-bold text-white backdrop-blur transition hover:scale-105 hover:bg-white/20"
              >
                <FontAwesomeIcon icon={faWhatsapp} />
                {isAr ? 'واتساب' : 'WhatsApp'}
              </a>
            </div>
          </div>
        </div>
      </section>

    </div>
  )
}
