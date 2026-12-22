import { useEffect, useState } from 'react'
import { useBackClose } from '../utils/backStack'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChevronLeft, faChevronRight, faXmark } from '@fortawesome/free-solid-svg-icons'

/**
 * صور للعرض بس: مربعات صغيرة (المصغّرة) وبالضغط الصورة الكبيرة على الشاشة كلها.
 * photos: [{url, thumb_url?, caption?}]
 */
export default function PhotoGrid({ photos, ar = true, className = 'grid-cols-3 sm:grid-cols-4' }) {
  const [at, setAt] = useState(null)
  const open = at === null ? null : photos[at]
  useBackClose(open !== null, () => setAt(null))

  useEffect(() => {
    if (at === null) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setAt(null)
      if (e.key === 'ArrowLeft') setAt((i) => (i + (ar ? 1 : -1) + photos.length) % photos.length)
      if (e.key === 'ArrowRight') setAt((i) => (i + (ar ? -1 : 1) + photos.length) % photos.length)
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [at, ar, photos.length])

  if (!photos?.length) return null
  const step = (d) => (e) => {
    e.stopPropagation()
    setAt((i) => (i + d + photos.length) % photos.length)
  }

  return (
    <>
      <ul className={`grid gap-2 ${className}`}>
        {photos.map((p, i) => (
          <li key={p.url}>
            <button
              type="button"
              onClick={() => setAt(i)}
              className="block w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
              aria-label={p.caption || (ar ? `صورة ${i + 1}` : `Photo ${i + 1}`)}
            >
              <img src={p.thumb_url || p.url} alt={p.caption || ''} loading="lazy" decoding="async" className="aspect-square w-full object-cover" />
            </button>
            {p.caption && <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{p.caption}</p>}
          </li>
        ))}
      </ul>

      {open && (
        <div role="dialog" aria-modal="true" className="no-print fixed inset-0 z-[60] flex flex-col bg-slate-950" onClick={() => setAt(null)}>
          <div className="flex items-center justify-between p-3 text-white">
            <button type="button" onClick={() => setAt(null)} aria-label={ar ? 'اقفل' : 'Close'} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <FontAwesomeIcon icon={faXmark} />
            </button>
            {photos.length > 1 && <span className="text-sm text-white/70" dir="ltr">{at + 1} / {photos.length}</span>}
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center p-2">
            <img src={open.url} alt={open.caption || ''} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
            {photos.length > 1 && (
              <>
                <button type="button" onClick={step(-1)} aria-label={ar ? 'اللي قبلها' : 'Previous'} className="absolute start-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
                  <FontAwesomeIcon icon={ar ? faChevronRight : faChevronLeft} />
                </button>
                <button type="button" onClick={step(1)} aria-label={ar ? 'اللي بعدها' : 'Next'} className="absolute end-2 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20">
                  <FontAwesomeIcon icon={ar ? faChevronLeft : faChevronRight} />
                </button>
              </>
            )}
          </div>
          {open.caption && <p className="p-3 text-center text-sm text-white">{open.caption}</p>}
        </div>
      )}
    </>
  )
}
