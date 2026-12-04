import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export default function NotFound() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  return (
    <section className="mx-auto max-w-xl px-4 py-28 text-center">
      <p className="text-6xl font-black text-amber-500" dir="ltr">404</p>
      <h1 className="mt-4 text-2xl font-black">{isAr ? 'الصفحة دي مش موجودة' : 'Page not found'}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">
        {isAr ? 'ممكن الرابط اتغيّر أو اتكتب غلط.' : 'The link may have changed or been typed wrong.'}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link to="/" className="rounded-xl bg-amber-500 px-6 py-2.5 font-bold text-slate-950 hover:bg-amber-600">
          {isAr ? 'الصفحة الرئيسية' : 'Home'}
        </Link>
        <Link to="/booking" className="rounded-xl border border-slate-300 px-6 py-2.5 font-bold dark:border-slate-700">
          {isAr ? 'احجز موعد' : 'Book now'}
        </Link>
      </div>
    </section>
  )
}
