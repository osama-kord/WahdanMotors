import front from '../assets/center/front-1600.webp'
import frontSmall from '../assets/center/front-960.webp'
import { HIDDEN, useSiteImages } from '../utils/siteImages'

// واجهة المركز كاملة، صورة واحدة، وبتتغير من «صور الموقع» في اللوحة.
// أرقام لوحات عربيات العملاء متغطية في الصورة الأصلية نفسها.
// children: كارت المواعيد والتليفون تحت الصورة
export default function HeroPhoto({ isAr, children }) {
  const { hero } = useSiteImages()
  return (
    <figure>
      {hero !== HIDDEN && (
        <img
          src={hero || front}
          srcSet={hero ? undefined : `${frontSmall} 960w, ${front} 1600w`}
          sizes="(min-width: 1024px) 540px, 100vw"
          width="1600"
          height="1067"
          alt={isAr ? 'واجهة مركز وهدان موتورز لخدمة السيارات في طنطا' : 'The Wahdan Motors service center in Tanta'}
          fetchPriority="high"
          decoding="async"
          className="aspect-[3/2] w-full rounded-xl bg-slate-200 object-cover dark:bg-slate-800"
        />
      )}
      {children}
    </figure>
  )
}
