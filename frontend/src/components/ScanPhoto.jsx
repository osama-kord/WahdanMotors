import Reveal from './Reveal'
import scan from '../assets/center/scan-side-960.webp'
import scanSmall from '../assets/center/scan-side-640.webp'

// وهدان بجهاز كشف الأعطال. الصورة أبيض وأسود والجهاز بس هو اللي ملوّن.
export default function ScanPhoto({ isAr }) {
  return (
    <Reveal>
      <img src={scan} srcSet={`${scanSmall} 640w, ${scan} 960w`} sizes="(min-width: 1152px) 532px, (min-width: 768px) 50vw, 100vw"
        width="960" height="720" loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-xl object-cover"
        alt={isAr ? 'وهدان بيفحص عربية بجهاز كشف الأعطال' : 'Wahdan checking a car with a diagnostic scanner'} />
    </Reveal>
  )
}
