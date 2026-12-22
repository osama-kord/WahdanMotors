import Reveal from './Reveal'
import { OIL_PHOTOS } from './oilPhotos'
import { pick } from '../utils/siteInfo'

// الكلام والزيوت من لوحة التحكم. القسم بيختفي لو القايمة فاضية.
// كمبيوتر: أول كام صورة كبار (نص العرض) بحيث الباقي يكمّل صفوف من تلاتة.
// موبايل: صورتين في الصف، والأولى بعرض الشاشة لو العدد فردي.
export default function Oils({ content, isAr }) {
  const oils = content.oils || []
  if (!oils.length) return null
  const big = { 0: 0, 1: 4, 2: 2 }[oils.length % 3]
  const text = pick(content, 'oils_text', isAr)
  return (
    <section id="oils" aria-labelledby="oils-title" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 lg:py-24">
      <Reveal>
        <h2 id="oils-title" className="text-3xl font-extrabold text-slate-950 md:text-4xl dark:text-white">
          {pick(content, 'oils_title', isAr) || (isAr ? 'الزيوت' : 'Oils')}
        </h2>
        {text && <p className="mt-4 max-w-xl leading-relaxed text-slate-600 dark:text-slate-300">{text}</p>}
      </Reveal>
      <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-6 md:gap-x-6 md:gap-y-9">
        {oils.map((o, i) => {
          const photo = OIL_PHOTOS[o.image]
          const wide = i === 0 && oils.length % 2 === 1
          const type = pick(o, 'type', isAr)
          return (
            <Reveal
              as="li"
              key={`${o.name}-${i}`}
              delay={(i % 3) * 100}
              className={`${wide ? 'col-span-2' : ''} ${i < big ? 'md:col-span-3' : 'md:col-span-2'}`}
            >
              <div className="overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800">
                <img
                  src={photo?.src || o.image}
                  srcSet={photo && `${photo.small} 640w, ${photo.src} 1280w`}
                  sizes={`(min-width: 1152px) ${i < big ? '548px' : '358px'}, (min-width: 768px) ${i < big ? '50vw' : '33vw'}, ${wide ? '100vw' : '50vw'}`}
                  width="1280"
                  height="720"
                  alt={`${type}: ${o.name}`}
                  loading="lazy"
                  decoding="async"
                  className="aspect-video w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>
              <h3 className="mt-3 font-bold leading-snug text-slate-900 md:text-lg dark:text-white"><bdi>{o.name}</bdi></h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{type}</p>
              {o.specs && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400"><bdi>{o.specs}</bdi></p>}
            </Reveal>
          )
        })}
      </ul>
    </section>
  )
}
