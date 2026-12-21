import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPlay, faXmark, faChevronLeft, faChevronRight, faExpand } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import { useInView } from '../utils/useInView'
import { useBackClose } from '../utils/backStack'

// الـ API بيرجّع رابط الصورة في image (والنسخة القديمة كانت url)
const photoSrc = (p) => p.image || p.url
const titleOf = (p, isAr) => (isAr ? p.title_ar : p.title_en || p.title_ar) || ''
const pad = (n) => String(n).padStart(2, '0')

function youtubeId(embedUrl) {
  const m = embedUrl.match(/embed\/([\w-]{11})/)
  return m ? m[1] : null
}

function VideoCard({ item, isAr, onDark = false }) {
  const { t } = useTranslation()
  const [playing, setPlaying] = useState(false)
  const ytId = youtubeId(item.embed_url)
  const title = titleOf(item, isAr)

  return (
    <div className={`group overflow-hidden rounded-xl border ${onDark ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'}`}>
      <div className="relative aspect-video bg-slate-900">
        {playing ? (
          <iframe
            src={`${item.embed_url}${item.embed_url.includes('?') ? '&' : '?'}autoplay=1`}
            title={title}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : (
          <button
            onClick={() => setPlaying(true)}
            className="absolute inset-0 h-full w-full"
            aria-label={t('gallery.play')}
          >
            {ytId && (
              <img
                src={`https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`}
                alt={title}
                className="h-full w-full object-cover"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-slate-950/20 transition-colors group-hover:bg-slate-950/35">
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg">
                <FontAwesomeIcon icon={faPlay} className="ms-0.5 text-xl" />
              </span>
            </span>
          </button>
        )}
      </div>
      <p className={`px-4 py-3 font-semibold ${onDark ? 'text-slate-100' : 'text-slate-800 dark:text-slate-100'}`}>{title}</p>
    </div>
  )
}

// Inside the framed home section the page already has its h2, so each kind is an h3.
function Heading({ framed, children }) {
  const Tag = framed ? 'h3' : 'h2'
  return (
    <Tag className={`mb-5 font-bold ${framed ? 'text-lg text-white' : 'font-display text-2xl text-slate-900 dark:text-white'}`}>
      {children}
    </Tag>
  )
}

function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

/* ── عرض الصورة بالحجم الكامل، بأسهم وبالكيبورد (Esc والأسهم) ── */
function Lightbox({ items, index, onIndex, onClose, isAr }) {
  const item = items[index]
  const n = items.length
  const closeRef = useRef(null)
  const go = (i) => onIndex((i + n) % n)

  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const opener = document.activeElement
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = before
      opener?.focus?.({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (n > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        // في العربي السهم الشمال هو «اللي بعده»
        const next = (e.key === 'ArrowLeft') === isAr
        onIndex((index + (next ? 1 : -1) + n) % n)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, n, isAr, onClose, onIndex])

  const PrevIcon = isAr ? faChevronRight : faChevronLeft
  const NextIcon = isAr ? faChevronLeft : faChevronRight
  const arrow = 'absolute top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/25'

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/90 p-4 animate-fade-in sm:p-10"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={titleOf(item, isAr)}
      dir={isAr ? 'rtl' : 'ltr'}
    >
      <figure className="relative flex max-h-full max-w-5xl flex-col items-center" onClick={(e) => e.stopPropagation()}>
        <img
          key={item.id}
          src={photoSrc(item)}
          alt={titleOf(item, isAr)}
          className="max-h-[78vh] w-auto rounded-xl object-contain animate-fade-in"
        />
        <figcaption className="mt-4 flex items-center gap-3 text-center font-semibold text-white">
          {titleOf(item, isAr)}
          {n > 1 && <span className="tabular text-sm text-white/60" dir="ltr">{index + 1} / {n}</span>}
        </figcaption>
      </figure>
      {n > 1 && (
        <>
          <button type="button" onClick={(e) => { e.stopPropagation(); go(index - 1) }} className={`${arrow} start-3 sm:start-6`} aria-label={isAr ? 'الصورة اللي قبلها' : 'Previous photo'}>
            <FontAwesomeIcon icon={PrevIcon} />
          </button>
          <button type="button" onClick={(e) => { e.stopPropagation(); go(index + 1) }} className={`${arrow} end-3 sm:end-6`} aria-label={isAr ? 'الصورة اللي بعدها' : 'Next photo'}>
            <FontAwesomeIcon icon={NextIcon} />
          </button>
        </>
      )}
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        className="absolute end-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg sm:end-6 sm:top-6"
        aria-label={isAr ? 'إغلاق' : 'Close'}
      >
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </div>,
    document.body,
  )
}

/* ── سلايدر صور المركز في الرئيسية ── */
const SLIDE_MS = 6000
// كل صورة بتقرّب ناحية مختلفة عشان الحركة متبقاش مكررة
const DRIFT = [['-2%', '-1%'], ['2%', '1%'], ['1.5%', '-1.5%'], ['-1.5%', '1.5%']]

function PhotoSlider({ photos, isAr, onOpen, hold }) {
  const n = photos.length
  const [index, setIndex] = useState(0)
  const [prev, setPrev] = useState(null)
  const [hover, setHover] = useState(false)
  const [ref, inView, reduce] = useInView({ once: false })
  const pageVisible = usePageVisible()
  const thumbsRef = useRef(null)
  const touchX = useRef(null)
  const at = Math.min(index, n - 1)
  const auto = n > 1 && !reduce
  const paused = hover || hold || !inView || !pageVisible

  const go = (i) => {
    const next = (i + n) % n
    if (next === at) return
    setPrev(at)
    setIndex(next)
  }

  // الصورة الخارجة بتفضل مقرّبة لحد ما تختفي، وبعدها ترجع لحجمها عشان تقرّب تاني لما يجي دورها
  useEffect(() => {
    if (prev === null) return undefined
    const id = setTimeout(() => setPrev(null), 1100)
    return () => clearTimeout(id)
  }, [prev])

  // الصورة الصغيرة بتاعة الصورة الظاهرة بتيجي في نص الشريط (الشريط بس اللي بيتحرك، مش الصفحة)
  useEffect(() => {
    const box = thumbsRef.current
    const el = box?.children[at]
    if (!box || !el) return
    const b = box.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    box.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: reduce ? 'auto' : 'smooth' })
  }, [at, reduce])

  const current = photos[at]
  const PrevIcon = isAr ? faChevronRight : faChevronLeft
  const NextIcon = isAr ? faChevronLeft : faChevronRight
  const arrow = 'absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-slate-950/40 text-white backdrop-blur transition-colors hover:bg-slate-950/70 sm:h-12 sm:w-12'

  return (
    <div
      ref={ref}
      className={paused ? 'slider-paused' : ''}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocusCapture={() => setHover(true)}
      onBlurCapture={() => setHover(false)}
      aria-roledescription={n > 1 ? 'carousel' : undefined}
      aria-label={isAr ? 'صور من المركز' : 'Photos from the center'}
    >
      <div
        className="relative aspect-[4/3] touch-pan-y overflow-hidden rounded-2xl bg-slate-900 shadow-2xl shadow-black/40 sm:aspect-[16/9] lg:aspect-[21/9]"
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX }}
        onTouchEnd={(e) => {
          const dx = e.changedTouches[0].clientX - (touchX.current ?? e.changedTouches[0].clientX)
          if (Math.abs(dx) > 40) go(at + (dx > 0 ? 1 : -1) * (isAr ? 1 : -1))
          touchX.current = null
        }}
      >
        {photos.map((p, i) => {
          const active = i === at
          const [x, y] = DRIFT[i % DRIFT.length]
          return (
            <div
              key={p.id}
              className={`absolute inset-0 transition-opacity duration-1000 ease-out ${active ? 'opacity-100' : 'opacity-0'}`}
              aria-hidden={active ? undefined : 'true'}
            >
              <img
                src={photoSrc(p)}
                alt={titleOf(p, isAr)}
                width={p.width || undefined}
                height={p.height || undefined}
                loading={i === 0 ? 'eager' : 'lazy'}
                draggable={false}
                className={`slide-img h-full w-full object-cover ${active || i === prev ? 'kb' : ''}`}
                style={{ '--kb-x': x, '--kb-y': y, '--kb-dur': `${SLIDE_MS + 1500}ms` }}
              />
            </div>
          )
        })}

        {/* الضغط على الصورة بيفتحها بالحجم الكامل */}
        <button type="button" onClick={() => onOpen(at)} className="absolute inset-0 cursor-zoom-in" aria-label={isAr ? `كبّر الصورة: ${titleOf(current, isAr)}` : `Enlarge photo: ${titleOf(current, isAr)}`} />

        {auto && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/15">
            <div
              key={at}
              className="slide-progress h-full bg-band"
              style={{ '--slide-dur': `${SLIDE_MS}ms` }}
              onAnimationEnd={() => go(at + 1)}
            />
          </div>
        )}

        <span aria-hidden="true" className="pointer-events-none absolute end-3 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-slate-950/40 text-sm text-white backdrop-blur sm:end-5 sm:top-5">
          <FontAwesomeIcon icon={faExpand} />
        </span>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent px-5 pb-5 pt-24 sm:px-8 sm:pb-7">
          <div key={at} className="slide-caption flex items-end justify-between gap-4">
            <p className="text-lg font-bold leading-snug text-white sm:text-2xl">{titleOf(current, isAr)}</p>
            {n > 1 && (
              <p className="shrink-0 font-display font-bold tabular text-white/60" dir="ltr">
                <span className="text-2xl text-white sm:text-3xl">{pad(at + 1)}</span>
                <span className="text-sm"> / {pad(n)}</span>
              </p>
            )}
          </div>
        </div>

        {n > 1 && (
          <>
            <button type="button" onClick={() => go(at - 1)} className={`${arrow} start-3 sm:start-5`} aria-label={isAr ? 'الصورة اللي قبلها' : 'Previous photo'}>
              <FontAwesomeIcon icon={PrevIcon} />
            </button>
            <button type="button" onClick={() => go(at + 1)} className={`${arrow} end-3 sm:end-5`} aria-label={isAr ? 'الصورة اللي بعدها' : 'Next photo'}>
              <FontAwesomeIcon icon={NextIcon} />
            </button>
          </>
        )}
      </div>

      {n > 1 && (
        <div ref={thumbsRef} className="thumbs mt-4 flex gap-3 overflow-x-auto px-1 py-2">
          {photos.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => go(i)}
              aria-label={`${titleOf(p, isAr)} (${i + 1}/${n})`}
              aria-current={i === at ? 'true' : undefined}
              className={`h-16 w-24 shrink-0 overflow-hidden rounded-lg transition-all duration-300 sm:h-20 sm:w-32 ${
                i === at
                  ? 'opacity-100 ring-2 ring-band ring-offset-2 ring-offset-slate-950 dark:ring-offset-slate-900'
                  : 'opacity-45 hover:opacity-90'
              }`}
            >
              <img src={p.thumb_url || photoSrc(p)} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export default function Gallery({ framed = false }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [items, setItems] = useState([])
  const [lightbox, setLightbox] = useState(null)
  useBackClose(lightbox !== null, () => setLightbox(null))

  useEffect(() => {
    api.get('/gallery/').then((res) => setItems(res.data)).catch(() => {})
  }, [])

  const photos = items.filter((x) => x.kind === 'photo' && photoSrc(x))
  const videos = items.filter((x) => x.kind === 'video' && x.embed_url)

  if (photos.length === 0 && videos.length === 0) return null

  const viewer = lightbox !== null && photos[lightbox] && (
    <Lightbox items={photos} index={lightbox} onIndex={setLightbox} onClose={() => setLightbox(null)} isAr={isAr} />
  )

  const videoGrid = videos.length > 0 && (
    <section>
      <Heading framed={framed}>{t('gallery.videosTitle')}</Heading>
      <div className="grid gap-5 sm:grid-cols-2">
        {videos.map((v) => (
          <VideoCard key={v.id} item={v} isAr={isAr} onDark={framed} />
        ))}
      </div>
    </section>
  )

  if (framed) {
    return (
      <section className="bg-slate-950 py-20 text-white lg:py-24 dark:bg-slate-900">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-3xl font-extrabold md:text-4xl">{isAr ? 'من داخل المركز' : 'Inside the center'}</h2>
          <p className="mt-3 text-slate-300">{isAr ? 'لقطات من شغلنا اليومي في المركز.' : 'Snapshots from our everyday work.'}</p>
          <div className="mt-8 space-y-12">
            {photos.length > 0 && <PhotoSlider photos={photos} isAr={isAr} onOpen={setLightbox} hold={lightbox !== null} />}
            {videoGrid}
          </div>
        </div>
        {viewer}
      </section>
    )
  }

  return (
    <div className="mt-16 space-y-12">
      {photos.length > 0 && (
        <section>
          <Heading framed={false}>{t('gallery.photosTitle')}</Heading>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p, i) => (
              <button
                key={p.id}
                onClick={() => setLightbox(i)}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-start transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
              >
                <div className="aspect-video overflow-hidden">
                  <img
                    src={p.thumb_url || photoSrc(p)}
                    width={p.width || undefined}
                    height={p.height || undefined}
                    alt={titleOf(p, isAr)}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    loading="lazy"
                  />
                </div>
                <div className="px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {titleOf(p, isAr)}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
      {videoGrid}
      {viewer}
    </div>
  )
}
