import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { money } from '../utils/money'
import { DAY_AR, DAY_EN, FOUNDED_YEAR, cairoNow, daysBetween, loadSiteInfo, openStatus, openingHoursLines, pick, pickItem } from '../utils/siteInfo'
import { formatClock, formatDayMonth } from '../utils/dates'
import { DEFAULT_WA_MESSAGE, waLink } from '../utils/whatsapp'
import { Bidi, Ltr } from '../utils/bidi'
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
  faMobileScreenButton,
  faCar,
  faCheckCircle,
  faClock,
  faCalendarCheck,
} from '@fortawesome/free-solid-svg-icons'
import { faWhatsapp } from '@fortawesome/free-brands-svg-icons'
import api from '../api/client'
import Gallery from '../components/Gallery'
import Offers from '../components/Offers'
import Oils from '../components/Oils'
import Reveal from '../components/Reveal'
import { BrandsMarquee, Faq, StatsBand, StepsTimeline, Testimonials } from '../components/Landing'
import workshopHero from '../assets/workshop-front.webp'
import workshopHeroSmall from '../assets/workshop-front-960.webp'
import diagnosticsImg from '../assets/diagnostics.jpg'

// «مفتوح دلوقتي» حسب الساعة في مصر، وبتتحدث لوحدها كل نص دقيقة
function LiveStatus({ hours, isAr }) {
  const [now, setNow] = useState(() => cairoNow())
  useEffect(() => {
    const id = setInterval(() => setNow(cairoNow()), 30000)
    return () => clearInterval(id)
  }, [])
  const st = openStatus(hours, now)
  if (!st) return null
  const when = st.open ? '' : st.inDays === 0
    ? (isAr ? 'النهارده' : 'today')
    : st.inDays === 1 ? (isAr ? 'بكرة' : 'tomorrow') : (isAr ? DAY_AR : DAY_EN)[st.day]
  return (
    <p className="inline-flex min-h-8 items-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-white">
      <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
        {st.open && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />}
        <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${st.open ? 'bg-emerald-500' : 'bg-slate-400'}`} />
      </span>
      {st.open ? (isAr ? 'مفتوح دلوقتي' : 'Open now') : (isAr ? 'مقفول دلوقتي' : 'Closed now')}
      <span className="font-normal text-slate-500 dark:text-slate-400">
        {'· '}
        {st.open
          ? `${isAr ? 'لحد' : 'until'} ${formatClock(st.close, isAr)}`
          : `${isAr ? 'بيفتح' : 'opens'} ${when} ${formatClock(st.at, isAr)}`}
      </span>
    </p>
  )
}

// «أقرب ميعاد فاضي» من نظام الحجز نفسه، والضغط عليه بيفتح الحجز والميعاد متختار
function NextSlot({ isAr }) {
  const [next, setNext] = useState(null)
  useEffect(() => {
    let alive = true
    api.get('/availability/next/').then((res) => { if (alive) setNext(res.data?.next || null) }).catch(() => {})
    return () => { alive = false }
  }, [])
  if (!next) return null
  const inDays = daysBetween(cairoNow().date, next.date)
  let day
  if (inDays <= 0) day = isAr ? 'النهارده' : 'today'
  else if (inDays === 1) day = isAr ? 'بكرة' : 'tomorrow'
  else if (inDays < 7) {
    const d = new Date(`${next.date}T00:00:00Z`).getUTCDay()
    day = (isAr ? DAY_AR : DAY_EN)[(d + 6) % 7]
  } else day = formatDayMonth(next.date, isAr)
  return (
    <Link
      to={`/booking?date=${next.date}&time=${next.time}`}
      className="group inline-flex min-h-11 items-center gap-2 text-sm"
    >
      <FontAwesomeIcon icon={faCalendarCheck} className="text-plate-600 dark:text-band" />
      <span className="text-slate-600 dark:text-slate-300">{isAr ? 'أقرب ميعاد فاضي:' : 'Next free slot:'}</span>
      <span className="font-bold text-slate-900 underline decoration-signal-500/40 decoration-2 underline-offset-4 transition-colors group-hover:decoration-signal-500 dark:text-white dark:decoration-band/50 dark:group-hover:decoration-band">
        {day} {formatClock(next.time, isAr)}
      </span>
    </Link>
  )
}

export default function Home() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [site, setSite] = useState(null)
  const [services, setServices] = useState([])

  useEffect(() => {
    let alive = true
    loadSiteInfo(isAr ? 'ar' : 'en').then((data) => {
      if (alive) setSite(data)
    })
    return () => { alive = false }
  }, [isAr])

  useEffect(() => {
    api.get('/services/').then((res) => setServices(res.data)).catch(() => {})
  }, [])

  const content = site?.content || {}
  const waHref = waLink(site?.whatsapp, DEFAULT_WA_MESSAGE)
  const phone = site?.phone || ''
  const mobile = site?.mobile || ''
  const hoursLines = openingHoursLines(site?.opening_hours, isAr)
  const Arrow = isAr ? faArrowLeft : faArrowRight

  const whyIcons = [faBolt, faAward, faHeadset, faTags, faShieldHalved, faStar]
  const features = (content.why_cards || []).map((c, i) => ({
    icon: whyIcons[i % whyIcons.length],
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
  const steps = (content.steps || []).map((x) => pickItem(x, isAr))

  return (
    <div className="overflow-x-hidden">

      {/* ── Hero: what the workshop does, and the one action that matters ── */}
      <section className="bg-slate-50 dark:bg-slate-950">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-10 sm:pt-14 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pb-24 lg:pt-20">
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-x-4 gap-y-3 animate-fade-up">
              {heroBadge && (
                <p className="inline-flex items-center gap-2 text-sm font-semibold text-plate-700 dark:text-band">
                  <FontAwesomeIcon icon={faShieldHalved} />
                  {heroBadge}
                </p>
              )}
              <p className="inline-flex min-h-8 items-center gap-2 rounded-full bg-plate-700 px-3 text-sm font-bold text-white dark:bg-plate-800">
                <FontAwesomeIcon icon={faAward} />
                {isAr ? `من سنة ${FOUNDED_YEAR}` : `Since ${FOUNDED_YEAR}`}
              </p>
              <LiveStatus hours={site?.opening_hours} isAr={isAr} />
            </div>
            <h1 className="animate-fade-up-delay-1 text-[2.5rem] font-extrabold leading-[1.18] text-slate-950 sm:text-5xl lg:text-[3.5rem] dark:text-white">
              {heroTitle}
              {heroHighlight && (<><br />{heroHighlight}</>)}
            </h1>
            <p className="animate-fade-up-delay-2 mt-5 max-w-[46ch] text-lg leading-relaxed text-slate-600 dark:text-slate-300">
              {pick(content, 'hero_subtitle', isAr)}
            </p>
            {services.length > 0 && (
              <div className="animate-fade-up-delay-2 mt-7">
                <p className="text-sm font-bold text-slate-900 dark:text-white">{isAr ? 'عربيتك محتاجة إيه؟' : 'What does your car need?'}</p>
                <ul className="mt-3 flex flex-wrap gap-2">
                  {services.slice(0, 5).map((s) => (
                    <li key={s.id}>
                      <Link
                        to={`/booking?service=${s.id}`}
                        className="inline-flex min-h-10 items-center rounded-full border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:border-signal-500 hover:bg-signal-50 hover:text-signal-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-band dark:hover:bg-slate-800 dark:hover:text-band"
                      >
                        {isAr ? s.name_ar : s.name_en || s.name_ar}
                      </Link>
                    </li>
                  ))}
                  <li>
                    <Link to="/services" className="inline-flex min-h-10 items-center gap-2 px-2 text-sm font-semibold text-plate-700 hover:text-plate-900 dark:text-band dark:hover:text-white">
                      {isAr ? 'كل الخدمات' : 'All services'}
                      <FontAwesomeIcon icon={Arrow} className="text-xs" />
                    </Link>
                  </li>
                </ul>
              </div>
            )}
            <div className="animate-fade-up-delay-3 mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                to="/booking"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-signal-500 px-6 text-base font-bold text-white shadow-[0_1px_0_rgba(14,15,18,0.15)] transition-colors hover:bg-signal-600"
              >
                {t('landing.ctaPrimary')}
              </Link>
              {services.length === 0 && (
                <Link
                  to="/services"
                  className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-slate-300 bg-white px-6 text-base font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                >
                  {t('landing.ctaSecondary')}
                </Link>
              )}
              <NextSlot isAr={isAr} />
            </div>
            {trustItems.length > 0 && (
              <ul className="animate-fade-up-delay-4 mt-8 flex flex-wrap gap-x-6 gap-y-2">
                {trustItems.map((b) => (
                  <li key={b} className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <FontAwesomeIcon icon={faCheck} className="text-plate-600 dark:text-band" />
                    {b}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <figure className="relative">
            <img
              src={workshopHero}
              srcSet={`${workshopHeroSmall} 960w, ${workshopHero} 1600w`}
              sizes="(min-width: 1024px) 540px, 100vw"
              width="1600"
              height="1200"
              alt={isAr ? 'واجهة مركز وهدان موتورز لخدمة السيارات في طنطا' : 'The Wahdan Motors service center in Tanta'}
              fetchPriority="high"
              decoding="async"
              className="aspect-[4/3.3] w-full rounded-xl object-cover"
            />
            {(hoursLines.length > 0 || phone || mobile) && (
              /* الكارت تحت الصورة ومركب على حرفها التحتاني بس (الأرضية)، عشان ميغطيش جوه المركز */
              <figcaption className="animate-fade-up-delay-3 relative z-10 mx-3 -mt-8 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-[0_16px_40px_-20px_rgba(14,15,18,0.45)] sm:mx-6 sm:grid-cols-2 sm:gap-6 dark:border-slate-800 dark:bg-slate-900">
                {hoursLines.length > 0 && (
                  <div className="flex items-start gap-3 text-sm">
                    <FontAwesomeIcon icon={faClock} className="mt-1 text-plate-600 dark:text-band" />
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{isAr ? 'مواعيد الشغل' : 'Opening hours'}</p>
                      {hoursLines.map((l) => <p key={l} className="text-slate-600 dark:text-slate-300"><Bidi text={l} /></p>)}
                    </div>
                  </div>
                )}
                {(phone || mobile) && (
                  <div className="border-t border-slate-100 pt-1 sm:border-s sm:border-t-0 sm:ps-6 sm:pt-0 dark:border-slate-800">
                    {[[phone, faPhone], [mobile, faMobileScreenButton]].filter(([n]) => n).map(([n, icon]) => (
                      <a key={n} href={`tel:${n}`} className="flex min-h-10 items-center gap-3 text-sm font-bold text-plate-700 dark:text-band">
                        <FontAwesomeIcon icon={icon} className="w-4" />
                        <Ltr>{n}</Ltr>
                      </a>
                    ))}
                  </div>
                )}
              </figcaption>
            )}
          </figure>
        </div>
      </section>

      {/* ── Promise strip ── */}
      {stripItems.length > 0 && (
        <section className="bg-plate-700 text-white dark:bg-plate-900">
          <ul className="mx-auto grid max-w-6xl gap-x-8 gap-y-4 px-4 py-7 sm:grid-cols-3">
            {stripItems.map((x, i) => (
              <Reveal as="li" key={x.ar} delay={i * 120} className="flex items-center gap-3 font-semibold">
                <FontAwesomeIcon icon={stripIcons[i % stripIcons.length]} className="text-band" />
                {pickItem(x, isAr)}
              </Reveal>
            ))}
          </ul>
        </section>
      )}

      <BrandsMarquee brands={content.brands} isAr={isAr} />

      <Reveal><Offers /></Reveal>

      {/* ── Why us ── */}
      {features.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-20 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.6fr]">
            <Reveal className="lg:sticky lg:top-28 lg:self-start">
              <h2 className="text-3xl font-extrabold leading-tight text-slate-950 md:text-4xl dark:text-white">
                {isAr ? 'ليه تختار وهدان موتورز؟' : 'Why choose Wahdan Motors?'}
              </h2>
              <p className="mt-4 max-w-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {isAr ? 'خدمة واضحة وأسعار معروفة قبل ما نبدأ.' : 'Clear service and prices you know before we start.'}
              </p>
            </Reveal>
            <div className="grid gap-4 sm:grid-cols-2">
              {features.map((f, i) => (
                <Reveal key={f.title} delay={(i % 2) * 100 + Math.floor(i / 2) * 60}>
                  <div className="group flex h-full gap-4 rounded-xl border border-slate-200 bg-white p-5 transition sm:block sm:p-6 duration-300 hover:-translate-y-1 hover:border-signal-500/40 hover:shadow-[0_20px_40px_-24px_rgba(14,15,18,0.35)] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-band/40">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-signal-50 text-signal-600 transition-colors duration-300 group-hover:bg-signal-500 group-hover:text-white dark:bg-slate-800 dark:text-band dark:group-hover:bg-band dark:group-hover:text-slate-950">
                      <FontAwesomeIcon icon={f.icon} />
                    </span>
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 sm:mt-4 dark:text-white">{f.title}</h3>
                      <p className="mt-1.5 leading-relaxed text-slate-600 sm:mt-2 dark:text-slate-300">{f.desc}</p>
                    </div>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      <StatsBand stats={content.stats} isAr={isAr} />

      {/* ── How it works: a real sequence, so it is numbered ── */}
      {steps.length > 0 && (
        <section className="border-y border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto max-w-6xl px-4">
            <Reveal as="h2" className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
              {isAr ? 'إزاي بنشتغل معاك' : 'How it works'}
            </Reveal>
            <StepsTimeline steps={steps} isAr={isAr} />
          </div>
        </section>
      )}

      {/* ── Diagnostics spotlight ── */}
      {spotlightTitle && (
        <section className="mx-auto max-w-6xl px-4 py-20 lg:py-24">
          <div className="grid items-center gap-10 md:grid-cols-2 md:gap-14">
            <Reveal className="overflow-hidden rounded-xl">
              <img
                src={content.spotlight_image || diagnosticsImg}
                alt={spotlightTitle}
                loading="lazy"
                className="aspect-[4/3] w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
              />
            </Reveal>
            <Reveal delay={120}>
              <h2 className="text-3xl font-extrabold leading-tight text-slate-950 dark:text-white">{spotlightTitle}</h2>
              <p className="mt-4 leading-relaxed text-slate-600 dark:text-slate-300">{pick(content, 'spotlight_text', isAr)}</p>
              {spotlightBullets.length > 0 && (
                <ul className="mt-6 space-y-3">
                  {spotlightBullets.map((item) => (
                    <li key={item} className="flex items-start gap-3 text-slate-800 dark:text-slate-200">
                      <FontAwesomeIcon icon={faCheck} className="mt-1.5 text-plate-600 dark:text-band" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
              <Link
                to="/booking"
                className="mt-8 inline-flex min-h-12 items-center rounded-lg bg-signal-500 px-6 font-bold text-white transition-colors hover:bg-signal-600"
              >
                {t('landing.ctaPrimary')}
              </Link>
            </Reveal>
          </div>
        </section>
      )}

      {/* ── Services: read like the price board on the workshop wall ── */}
      {services.length > 0 && (
        <section className="bg-slate-50 py-20 dark:bg-slate-950 lg:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <Reveal className="flex flex-wrap items-end justify-between gap-4">
              <h2 className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
                {t('landing.servicesPreviewTitle')}
              </h2>
              <Link to="/services" className="inline-flex min-h-11 items-center gap-2 font-semibold text-plate-700 hover:text-plate-900 dark:text-band dark:hover:text-white">
                {isAr ? 'كل الخدمات' : 'All services'}
                <FontAwesomeIcon icon={Arrow} className="text-xs" />
              </Link>
            </Reveal>
            <Reveal as="ul" delay={100} className="mt-8 grid overflow-hidden rounded-xl border border-slate-200 bg-white md:grid-cols-2 dark:border-slate-800 dark:bg-slate-900">
              {services.slice(0, 6).map((s) => (
                <li key={s.id} className="flex flex-col gap-3 border-b border-slate-200 p-6 dark:border-slate-800 md:[&:nth-child(odd)]:border-e">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">{isAr ? s.name_ar : s.name_en || s.name_ar}</h3>
                    {s.price && (
                      <span className="shrink-0 font-display text-lg font-bold text-plate-700 dark:text-band">
                        {money(s.price)} <span className="text-sm font-semibold">{isAr ? 'ج.م' : 'EGP'}</span>
                      </span>
                    )}
                  </div>
                  <p className="flex-1 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {isAr ? s.description_ar : s.description_en || s.description_ar}
                  </p>
                  <Link
                    to={`/booking?service=${s.id}`}
                    className="group inline-flex min-h-11 w-fit items-center gap-2 text-sm font-bold text-plate-700 hover:text-plate-900 dark:text-band dark:hover:text-white"
                  >
                    {t('services.book')}
                    <FontAwesomeIcon icon={Arrow} className="text-xs transition-transform rtl:group-hover:-translate-x-1 ltr:group-hover:translate-x-1" />
                  </Link>
                </li>
              ))}
            </Reveal>
          </div>
        </section>
      )}

      <Oils isAr={isAr} />

      <Testimonials items={content.testimonials} reviewsUrl={content.reviews_url} isAr={isAr} />

      <Reveal><Gallery framed /></Reveal>

      <Faq faqs={content.faqs} isAr={isAr} waHref={waHref} />

      {/* ── Closing call to action ── */}
      <section className="mx-auto max-w-6xl px-4 py-20 lg:py-24">
        <Reveal className="grid items-center gap-8 rounded-2xl bg-plate-700 p-8 text-white md:grid-cols-[1.4fr_1fr] md:p-12 dark:bg-plate-900">
          <div>
            <h2 className="text-3xl font-extrabold md:text-4xl">{isAr ? 'جاهز تحجز ميعاد صيانة؟' : 'Ready to book a service?'}</h2>
            <p className="mt-3 max-w-lg text-lg text-plate-100">{isAr ? 'احجز أونلاين وهنأكدلك الميعاد في أقرب وقت.' : 'Book online and we will confirm your appointment soon.'}</p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <Link
              to="/booking"
              className="inline-flex min-h-12 items-center rounded-lg bg-white px-6 text-base font-bold text-plate-800 transition-colors hover:bg-plate-50"
            >
              {t('landing.ctaPrimary')}
            </Link>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-12 items-center gap-2 rounded-lg border border-white/40 px-6 text-base font-semibold text-white transition-colors hover:bg-white/10"
              >
                <FontAwesomeIcon icon={faWhatsapp} />
                {isAr ? 'واتساب' : 'WhatsApp'}
              </a>
            )}
          </div>
        </Reveal>
      </section>

    </div>
  )
}
