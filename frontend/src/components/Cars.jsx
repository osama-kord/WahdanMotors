import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCar } from '@fortawesome/free-solid-svg-icons'
import Reveal from './Reveal'
import { pick } from '../utils/siteInfo'

const makesOf = (row, isAr) => pick(row, 'makes', isAr).split(/[,،\n]/).map((m) => m.trim()).filter(Boolean)

// اللوجو بيتلوّن بلون الكلام، فبيبان في الفاتح والغامق من نفس الملف. ماركة من غير لوجو بتاخد شكل عربية.
function Logo({ src }) {
  if (!src) return <FontAwesomeIcon icon={faCar} className="text-2xl" />
  const mask = `url("${src}") center / contain no-repeat`
  return <span aria-hidden="true" className="block h-full w-full bg-current" style={{ mask, WebkitMask: mask }} />
}

// أنواع العربيات وماركاتها وشغلنا في كل نوع. الكلام من لوحة التحكم، والقسم بيختفي لو القايمة فاضية.
export default function Cars({ content, isAr }) {
  const cars = content.cars || []
  const any = cars.length > 0
  const [logoOf, setLogoOf] = useState(null)
  useEffect(() => {
    if (!any) return undefined
    let alive = true
    import('./carLogos').then((m) => { if (alive) setLogoOf(() => m.logoOf) }).catch(() => { if (alive) setLogoOf(() => () => null) })
    return () => { alive = false }
  }, [any])
  if (!any) return null
  const text = pick(content, 'cars_text', isAr)
  return (
    <section id="cars" aria-labelledby="cars-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 lg:pt-24">
      <Reveal className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h2 id="cars-title" className="text-3xl font-extrabold leading-tight text-slate-950 md:text-4xl dark:text-white">
            {pick(content, 'cars_title', isAr) || (isAr ? 'العربيات اللي بنشتغل عليها' : 'Cars we work on')}
          </h2>
          {text && <p className="mt-3 text-lg font-bold text-signal-600 dark:text-band">{text}</p>}
        </div>
        <Link
          to="/booking"
          className="hidden min-h-12 items-center rounded-lg bg-signal-500 px-6 font-bold text-white transition-colors hover:bg-signal-600 md:inline-flex"
        >
          {isAr ? 'احجز لعربيتك' : 'Book for your car'}
        </Link>
      </Reveal>
      <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200 dark:divide-slate-800 dark:border-slate-800">
        {cars.map((c, i) => (
          <Reveal key={`${c.name_ar}-${i}`} className="grid gap-5 py-7 md:grid-cols-[15rem_1fr] md:gap-10 md:py-9">
            <div>
              <h3 className="font-display text-2xl font-extrabold text-slate-950 dark:text-white">{pick(c, 'name', isAr)}</h3>
              <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">{pick(c, 'work', isAr)}</p>
            </div>
            <ul className="grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-5 sm:gap-x-4 lg:grid-cols-7">
              {makesOf(c, isAr).map((m) => (
                <li key={m} className="flex flex-col items-center gap-2 text-center text-slate-800 dark:text-slate-100">
                  <span className="flex h-12 w-14 items-center justify-center sm:h-14 sm:w-16">
                    {logoOf && <Logo src={logoOf(m)} />}
                  </span>
                  <span className="text-xs font-semibold leading-tight text-slate-600 sm:text-sm dark:text-slate-300">{m}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
