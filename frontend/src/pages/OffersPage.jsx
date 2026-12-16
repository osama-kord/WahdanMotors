import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faTag } from '@fortawesome/free-solid-svg-icons'
import { faFacebookF } from '@fortawesome/free-brands-svg-icons'
import { OffersGrid, useLiveOffers } from '../components/Offers'
import { loadSiteInfo } from '../utils/siteInfo'

// صفحة العروض: كل العروض السارية النهارده. لو مفيش، رسالة بتوجّه العميل للفيسبوك أو الحجز.
export default function OffersPage() {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const { status, offers } = useLiveOffers()
  const [facebook, setFacebook] = useState('')

  useEffect(() => {
    let alive = true
    loadSiteInfo(isAr ? 'ar' : 'en').then((d) => { if (alive) setFacebook(d?.facebook || '') })
    return () => { alive = false }
  }, [isAr])

  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-signal-500 text-white">
          <FontAwesomeIcon icon={faTag} />
        </span>
        <h1 className="text-3xl font-extrabold text-slate-950 sm:text-4xl dark:text-white">{isAr ? 'عروض وهدان موتورز' : 'Wahdan Motors offers'}</h1>
      </div>
      <p className="mt-3 max-w-xl text-slate-600 dark:text-slate-300">
        {isAr ? 'عروض وخصومات على خدمات الصيانة لفترة محدودة. احجز العرض أونلاين قبل ما يخلص.' : 'Limited-time deals on our services. Book an offer online before it ends.'}
      </p>

      {status === 'loading' && (
        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => <div key={n} className="h-96 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/60" />)}
        </div>
      )}

      {status === 'error' && (
        <p role="alert" className="mt-8 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          {isAr ? 'معرفناش نحمّل العروض. جرّب تاني بعد شوية.' : 'Could not load offers. Please try again shortly.'}
        </p>
      )}

      {status === 'ready' && offers.length > 0 && <OffersGrid offers={offers} />}

      {status === 'ready' && offers.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 px-6 py-14 text-center dark:border-slate-700">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-signal-50 text-xl text-signal-600 dark:bg-signal-950 dark:text-signal-300">
            <FontAwesomeIcon icon={faTag} />
          </span>
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">{isAr ? 'مفيش عروض شغالة دلوقتي' : 'No offers running right now'}</h2>
          <p className="mx-auto mt-2 max-w-md text-slate-600 dark:text-slate-300">
            {facebook
              ? (isAr ? 'تابع صفحتنا على فيسبوك عشان تعرف أول ما ينزل عرض جديد.' : 'Follow our Facebook page to hear about the next offer first.')
              : (isAr ? 'ارجع للصفحة دي قريب، أو احجز ميعادك دلوقتي بالأسعار العادية.' : 'Check back soon, or book now at regular prices.')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {facebook && (
              <a href={facebook} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#1877F2] px-5 text-sm font-bold text-white hover:bg-[#1465d0]">
                <FontAwesomeIcon icon={faFacebookF} />
                {isAr ? 'صفحتنا على فيسبوك' : 'Our Facebook page'}
              </a>
            )}
            <Link to="/booking" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
              {isAr ? 'احجز موعدك' : 'Book a visit'}
            </Link>
          </div>
        </div>
      )}
    </section>
  )
}
