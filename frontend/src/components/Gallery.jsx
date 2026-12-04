import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faPlay, faXmark } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'

function youtubeId(embedUrl) {
  const m = embedUrl.match(/embed\/([\w-]{11})/)
  return m ? m[1] : null
}

function VideoCard({ item, isAr }) {
  const { t } = useTranslation()
  const [playing, setPlaying] = useState(false)
  const ytId = youtubeId(item.embed_url)
  const title = isAr ? item.title_ar : item.title_en || item.title_ar

  return (
    <div className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-xl dark:border-slate-800 dark:bg-slate-900">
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
                className="h-full w-full object-cover opacity-85 transition group-hover:scale-105 group-hover:opacity-100"
              />
            )}
            <span className="absolute inset-0 flex items-center justify-center bg-black/10">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-red-600 text-white shadow-xl transition group-hover:scale-110">
                <FontAwesomeIcon icon={faPlay} className="ms-1 text-2xl" />
              </span>
            </span>
          </button>
        )}
      </div>
      <p className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-100">{title}</p>
    </div>
  )
}

function Lightbox({ item, onClose, isAr }) {
  const title = isAr ? item.title_ar : item.title_en || item.title_ar
  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 animate-fade-up"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={item.url}
          alt={title}
          className="max-h-[85vh] w-auto rounded-xl object-contain"
        />
        <p className="mt-3 text-center font-semibold text-white">{title}</p>
        <button
          onClick={onClose}
          className="absolute -top-3 -right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-900 shadow-lg"
          aria-label="close"
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      </div>
    </div>
  )
}

export default function Gallery({ framed = false }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const [items, setItems] = useState([])
  const [lightbox, setLightbox] = useState(null)

  useEffect(() => {
    api.get('/gallery/').then((res) => setItems(res.data)).catch(() => {})
  }, [])

  if (items.length === 0) return null

  const photos = items.filter((x) => x.kind === 'photo' && x.url)
  const videos = items.filter((x) => x.kind === 'video' && x.embed_url)

  if (photos.length === 0 && videos.length === 0) return null

  const body = (
    <div className={framed ? 'space-y-14' : 'mt-16 space-y-14'}>
      {photos.length > 0 && (
        <section>
          <div className="mb-6 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full bg-amber-500" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">
              {t('gallery.photosTitle')}
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {photos.map((p) => (
              <button
                key={p.id}
                onClick={() => setLightbox(p)}
                className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-start shadow-sm transition hover:-translate-y-1 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="aspect-video overflow-hidden">
                  <img
                    src={p.thumb_url || p.url}
                    width={p.width || undefined}
                    height={p.height || undefined}
                    alt={isAr ? p.title_ar : p.title_en || p.title_ar}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-110"
                    loading="lazy"
                  />
                </div>
                <div className="px-4 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  {isAr ? p.title_ar : p.title_en || p.title_ar}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {videos.length > 0 && (
        <section>
          <div className="mb-6 flex items-center gap-3">
            <span className="h-8 w-1.5 rounded-full bg-red-600" />
            <h2 className="text-2xl font-black text-slate-900 dark:text-white">
              {t('gallery.videosTitle')}
            </h2>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {videos.map((v) => (
              <VideoCard key={v.id} item={v} isAr={isAr} />
            ))}
          </div>
        </section>
      )}

      {lightbox && (
        <Lightbox item={lightbox} isAr={isAr} onClose={() => setLightbox(null)} />
      )}
    </div>
  )

  if (!framed) return body
  return (
    <section className="bg-slate-50 dark:bg-slate-900/50 py-16">
      <div className="mx-auto max-w-6xl px-4">
        <div className="mb-2 text-center">
          <span className="inline-block rounded-full bg-amber-100 px-4 py-1 text-xs font-bold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 mb-3">
            {isAr ? 'أعمالنا' : 'Our Work'}
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white">
            {isAr ? 'من داخل الورشة' : 'From Inside the Workshop'}
          </h2>
        </div>
        {body}
      </div>
    </section>
  )
}
