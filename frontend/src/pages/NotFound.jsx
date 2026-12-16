import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Plate from '../components/Plate'

export default function NotFound() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  return (
    <section className="mx-auto max-w-xl px-4 py-28 text-center">
      <Plate value={isAr ? 'غ ل ط 404' : 'ERR 404'} size="lg" />
      <h1 className="mt-8 text-3xl font-extrabold text-slate-950 dark:text-white">{isAr ? 'الصفحة دي مش موجودة' : 'Page not found'}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        {isAr ? 'ممكن الرابط اتغيّر أو اتكتب غلط.' : 'The link may have changed or been typed wrong.'}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="inline-flex min-h-12 items-center rounded-lg bg-signal-500 px-6 font-bold text-white hover:bg-signal-600">
          {isAr ? 'الصفحة الرئيسية' : 'Home'}
        </Link>
        <Link to="/booking" className="inline-flex min-h-12 items-center rounded-lg border border-slate-300 bg-white px-6 font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          {isAr ? 'احجز موعد' : 'Book now'}
        </Link>
      </div>
    </section>
  )
}
