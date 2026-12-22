import Reveal from './Reveal'
import xteer from '../assets/oils/xteer-g500.webp'
import xteerSmall from '../assets/oils/xteer-g500-640.webp'
import stark from '../assets/oils/stark.webp'
import starkSmall from '../assets/oils/stark-640.webp'
import shell from '../assets/oils/shell-helix.webp'
import shellSmall from '../assets/oils/shell-helix-640.webp'
import atf from '../assets/oils/xteer-atf.webp'
import atfSmall from '../assets/oils/xteer-atf-640.webp'
import mixed from '../assets/oils/mixed-oils-coolant.webp'
import mixedSmall from '../assets/oils/mixed-oils-coolant-640.webp'

// صور الرف الأول عشان هي الكبيرة. أسماء المنتجات ودرجات اللزوجة بالإنجليزي زي ما هي مكتوبة على العبوة
const OILS = [
  { src: stark, small: starkSmall, name: 'Stark / Stark Max', specs: '20W-50', ar: 'زيت موتور', en: 'Engine oil' },
  { src: atf, small: atfSmall, name: 'Hyundai XTeer ATF', specs: 'SP4 HP', ar: 'زيت فتيس أوتوماتيك', en: 'Automatic transmission fluid' },
  { src: xteer, small: xteerSmall, name: 'Hyundai XTeer G500', specs: '20W-50', ar: 'زيت موتور', en: 'Engine oil' },
  { src: shell, small: shellSmall, name: 'Shell Helix', specs: 'HX3 · HX5 · HX5 Plus · Ultra', ar: 'زيت موتور', en: 'Engine oil' },
  { src: mixed, small: mixedSmall, name: 'Total · Mobil · Nile', specs: 'Quartz 3000 · Super XHP · Mobil 1', ar: 'زيوت موتور ومياه تبريد', en: 'Engine oils and coolant' },
]

// موبايل: أول صورة بعرض الشاشة وتحتها 2×2. كمبيوتر: صورتين كبار وتحتهم تلاتة.
export default function Oils({ isAr }) {
  return (
    <section id="oils" aria-labelledby="oils-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 lg:py-24">
      <Reveal>
        <h2 id="oils-title" className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
          {isAr ? 'الزيوت والسوائل اللي بنستخدمها' : 'Oils and fluids we use'}
        </h2>
        <p className="mt-4 max-w-xl leading-relaxed text-slate-600 dark:text-slate-300">
          {isAr
            ? 'كلها موجودة على الرف عندنا في المركز، وبنختار منها اللي يناسب عربيتك.'
            : 'All on the shelf at our center. We pick the one that suits your car.'}
        </p>
      </Reveal>
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-6 md:gap-x-6 md:gap-y-9">
        {OILS.map((o, i) => (
          <Reveal
            as="li"
            key={o.name}
            delay={(i < 2 ? i : i - 2) * 100}
            className={`${i === 0 ? 'col-span-2' : ''} ${i < 2 ? 'md:col-span-3' : 'md:col-span-2'}`}
          >
            <div className="overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800">
              <img
                src={o.src}
                srcSet={`${o.small} 640w, ${o.src} 1280w`}
                sizes={`(min-width: 1152px) ${i < 2 ? '548px' : '358px'}, (min-width: 768px) ${i < 2 ? '50vw' : '33vw'}, ${i === 0 ? '100vw' : '50vw'}`}
                width="1280"
                height="720"
                alt={`${isAr ? o.ar : o.en}: ${o.name}`}
                loading="lazy"
                decoding="async"
                className="aspect-video w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
              />
            </div>
            <h3 className="mt-3 font-bold leading-snug text-slate-900 md:text-lg dark:text-white"><bdi dir="ltr">{o.name}</bdi></h3>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{isAr ? o.ar : o.en}</p>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400"><bdi dir="ltr">{o.specs}</bdi></p>
          </Reveal>
        ))}
      </ul>
    </section>
  )
}
