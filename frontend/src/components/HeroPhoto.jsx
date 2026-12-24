import front from '../assets/center/front-1600.webp'
import frontSmall from '../assets/center/front-960.webp'

// واجهة المركز كاملة، صورة واحدة. أرقام لوحات عربيات العملاء متغطية في الصورة نفسها.
// children: كارت المواعيد والتليفون تحت الصورة
export default function HeroPhoto({ isAr, children }) {
  return (
    <figure>
      <img
        src={front}
        srcSet={`${frontSmall} 960w, ${front} 1600w`}
        sizes="(min-width: 1024px) 540px, 100vw"
        width="1600"
        height="1067"
        alt={isAr ? 'واجهة مركز وهدان موتورز لخدمة السيارات في طنطا' : 'The Wahdan Motors service center in Tanta'}
        fetchPriority="high"
        decoding="async"
        className="aspect-[3/2] w-full rounded-xl bg-slate-200 object-cover dark:bg-slate-800"
      />
      {children}
    </figure>
  )
}
