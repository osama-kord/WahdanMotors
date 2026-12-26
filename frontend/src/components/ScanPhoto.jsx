import Reveal from './Reveal'
import scan from '../assets/center/scan-side-960.webp'
import scanSmall from '../assets/center/scan-side-640.webp'

// src: الصورة المرفوعة من «صور الموقع». من غيرها: وهدان بجهاز كشف الأعطال، أبيض وأسود والجهاز بس ملوّن.
export default function ScanPhoto({ src, isAr }) {
  return (
    <Reveal>
      <img src={src || scan} srcSet={src ? undefined : `${scanSmall} 640w, ${scan} 960w`} sizes="(min-width: 1152px) 532px, (min-width: 768px) 50vw, 100vw"
        width="960" height="720" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-xl object-cover"
        alt={isAr ? 'فحص عربية بجهاز كشف الأعطال في وهدان موتورز' : 'Checking a car with a diagnostic scanner at Wahdan Motors'} />
    </Reveal>
  )
}
