import { Link } from 'react-router-dom'
import Reveal from './Reveal'
import { pick } from '../utils/siteInfo'

const makesOf = (row, isAr) => pick(row, 'makes', isAr).split(/[,،\n]/).map((m) => m.trim()).filter(Boolean)

// أنواع العربيات وشغلنا في كل نوع. الكلام من لوحة التحكم، والقسم بيختفي لو القايمة فاضية.
export default function Cars({ content, isAr }) {
  const cars = content.cars || []
  if (!cars.length) return null
  const text = pick(content, 'cars_text', isAr)
  return (
    <section id="cars" aria-labelledby="cars-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-20 lg:pt-24">
      <div className="grid gap-8 lg:grid-cols-[0.8fr_1.6fr] lg:gap-10">
        <Reveal>
          <h2 id="cars-title" className="text-3xl font-extrabold leading-tight text-slate-950 md:text-4xl dark:text-white">
            {pick(content, 'cars_title', isAr) || (isAr ? 'العربيات اللي بنشتغل عليها' : 'Cars we work on')}
          </h2>
          {text && <p className="mt-4 max-w-sm text-lg font-bold text-signal-600 dark:text-band">{text}</p>}
          <Link
            to="/booking"
            className="mt-6 hidden min-h-12 items-center rounded-lg bg-signal-500 px-6 font-bold text-white transition-colors hover:bg-signal-600 lg:inline-flex"
          >
            {isAr ? 'احجز لعربيتك' : 'Book for your car'}
          </Link>
        </Reveal>
        <Reveal as="ul" delay={100} className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {cars.map((c, i) => (
            <li key={`${c.name_ar}-${i}`} className="grid gap-1 p-5 sm:grid-cols-[7rem_1fr] sm:items-baseline sm:gap-6 sm:p-6">
              <h3 className="font-display text-xl font-extrabold text-slate-950 dark:text-white">{pick(c, 'name', isAr)}</h3>
              <div>
                {makesOf(c, isAr).length > 0 && (
                  <ul className="mb-3 mt-2 flex flex-wrap gap-2 sm:mt-0">
                    {makesOf(c, isAr).map((m) => (
                      <li key={m} className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-100">{m}</li>
                    ))}
                  </ul>
                )}
                <p className="leading-relaxed text-slate-600 dark:text-slate-300">{pick(c, 'work', isAr)}</p>
              </div>
            </li>
          ))}
        </Reveal>
      </div>
    </section>
  )
}
