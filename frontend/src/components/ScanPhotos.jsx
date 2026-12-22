import Reveal from './Reveal'
import scan from '../assets/center/scan-1280.webp'
import scanSmall from '../assets/center/scan-640.webp'
import scanSide from '../assets/center/scan-side-640.webp'
import scanEngine from '../assets/center/scan-engine-640.webp'

// فني المركز بجهاز كشف الأعطال. الصور أبيض وأسود والجهاز بس هو اللي ملوّن،
// ورقم لوحة عربية العميل متغطي في الصورة نفسها.
export default function ScanPhotos({ isAr }) {
  const img = 'aspect-[4/3] w-full rounded-xl object-cover'
  return (
    <Reveal className="grid grid-cols-2 gap-3">
      <img src={scan} srcSet={`${scanSmall} 640w, ${scan} 1280w`} sizes="(min-width: 1152px) 532px, (min-width: 768px) 50vw, 100vw"
        width="1280" height="960" loading="lazy" decoding="async" className={`${img} col-span-2`}
        alt={isAr ? 'فني وهدان موتورز ماسك جهاز كشف الأعطال قدام عربية مفتوحة الكبوت' : 'Wahdan Motors technician holding a diagnostic scanner next to a car with its hood open'} />
      <img src={scanSide} width="640" height="480" loading="lazy" decoding="async" className={img}
        alt={isAr ? 'الفني بيقرا نتيجة الفحص على الجهاز' : 'The technician reading the scan results on the device'} />
      <img src={scanEngine} width="640" height="480" loading="lazy" decoding="async" className={img}
        alt={isAr ? 'جهاز كشف الأعطال فوق موتور العربية' : 'The diagnostic scanner held over the engine'} />
    </Reveal>
  )
}
