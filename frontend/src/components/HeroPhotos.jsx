import { useState } from 'react'
import front from '../assets/center/front-1600.webp'
import frontSmall from '../assets/center/front-960.webp'
import frontThumb from '../assets/center/front-240.webp'
import inside from '../assets/center/inside-960.webp'
import insideThumb from '../assets/center/inside-240.webp'
import equipment from '../assets/center/equipment-900.webp'
import equipmentThumb from '../assets/center/equipment-240.webp'

// صور حقيقية للمركز، كلها 3:2. أرقام لوحات عربيات العملاء متغطية في الصورة نفسها.
const PHOTOS = [
  { src: front, srcSet: `${frontSmall} 960w, ${front} 1600w`, thumb: frontThumb,
    ar: 'واجهة مركز وهدان موتورز لخدمة السيارات في طنطا', en: 'The Wahdan Motors service center in Tanta' },
  { src: inside, thumb: insideThumb,
    ar: 'المركز من جوه: رف الزيوت وحفرة الصيانة', en: 'Inside the center: the oil shelf and the service pit' },
  { src: equipment, thumb: equipmentThumb,
    ar: 'معدات الرفع والصيانة في المركز', en: 'Lifting and repair equipment at the center' },
]

// children: كارت المواعيد والتليفون اللي بيركب على حرف الصورة
export default function HeroPhotos({ isAr, children }) {
  const [at, setAt] = useState(0)
  const p = PHOTOS[at]
  const alt = (x) => (isAr ? x.ar : x.en)
  return (
    <figure className="relative">
      <img
        key={at}
        src={p.src}
        srcSet={p.srcSet}
        sizes="(min-width: 1024px) 540px, 100vw"
        width="1600"
        height="1067"
        alt={alt(p)}
        fetchPriority={at === 0 ? 'high' : 'auto'}
        decoding="async"
        className="aspect-[3/2] w-full rounded-xl bg-slate-200 object-cover dark:bg-slate-800"
      />
      {children}
      <div role="group" aria-label={isAr ? 'صور المركز' : 'Photos of the center'} className="mt-4 grid grid-cols-3 gap-3 sm:px-6">
        {PHOTOS.map((x, i) => (
          <button
            key={x.thumb}
            type="button"
            onClick={() => setAt(i)}
            aria-pressed={i === at}
            aria-label={alt(x)}
            className={`overflow-hidden rounded-lg ring-2 ring-offset-2 ring-offset-slate-50 transition dark:ring-offset-slate-950 ${i === at ? 'ring-signal-500 dark:ring-band' : 'opacity-75 ring-transparent hover:opacity-100'}`}
          >
            <img src={x.thumb} alt="" width="240" height="160" decoding="async" className="aspect-[3/2] w-full object-cover" />
          </button>
        ))}
      </div>
    </figure>
  )
}
