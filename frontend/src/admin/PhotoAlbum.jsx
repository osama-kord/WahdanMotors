import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCamera, faImages, faXmark, faTrash, faPen } from '@fortawesome/free-solid-svg-icons'
import api from '../api/client'
import { appendImage } from '../utils/imageUpload'
import { apiErrorMessage } from '../utils/apiErrors'
import { showToast } from '../components/Toast'
import { askConfirm, askText } from '../components/ActionSheet'
import { useBackClose } from '../utils/backStack'

const T = {
  ar: {
    camera: 'صوّر',
    gallery: 'من الصور',
    addTitle: 'إضافة صور',
    stageFor: 'الأول اختار الصورة من أنهي مرحلة، وبعدين صوّر أو اختار من الموبايل:',
    manageHint: 'دوس على أي صورة عشان تكبّرها، أو تكتب لها وصف، أو تنقلها لمرحلة تانية، أو تمسحها.',
    empty: 'مفيش صور لسه. صوّر المشكلة من الموبايل على طول.',
    uploading: (i, n) => `بيرفع ${i} من ${n}...`,
    uploaded: (n) => (n === 1 ? 'الصورة اترفعت' : `${n} صور اترفعوا`),
    error: 'حصلت مشكلة، جرّب تاني',
    loadError: 'ماقدرناش نحمّل الصور',
    caption: 'وصف الصورة',
    captionHint: 'مثلًا: تسريب زيت تحت الموتور',
    save: 'احفظ',
    del: 'امسح',
    delConfirm: 'تمسح الصورة دي؟',
    close: 'اقفل',
    moveTo: 'انقلها لـ',
    count: (n) => `${n} صورة`,
  },
  en: {
    camera: 'Take photo',
    gallery: 'From photos',
    addTitle: 'Add photos',
    stageFor: 'First pick the stage, then take a photo or choose from your phone:',
    manageHint: 'Tap any photo to enlarge it, add a caption, move it to another stage or delete it.',
    empty: 'No photos yet. Snap the problem straight from your phone.',
    uploading: (i, n) => `Uploading ${i} of ${n}...`,
    uploaded: (n) => (n === 1 ? 'Photo uploaded' : `${n} photos uploaded`),
    error: 'Something went wrong, try again',
    loadError: 'Could not load the photos',
    caption: 'Caption',
    captionHint: 'e.g. Oil leak under the engine',
    save: 'Save',
    del: 'Delete',
    delConfirm: 'Delete this photo?',
    close: 'Close',
    moveTo: 'Move to',
    count: (n) => `${n} photo(s)`,
  },
}

/**
 * ألبوم صور لأي سجل: endpoint بيرجّع/بياخد صور بالشكل {id, url, caption, stage?}.
 * stages اختياري: {key: label} عشان تتقسم (قبل/أثناء/بعد).
 */
export default function PhotoAlbum({ endpoint, title, stages = null }) {
  const { i18n } = useTranslation()
  const L = T[i18n.language === 'ar' ? 'ar' : 'en']
  const stageKeys = stages ? Object.keys(stages) : []
  const [photos, setPhotos] = useState(null)
  const [failed, setFailed] = useState(false)
  const [stage, setStage] = useState(stageKeys[0] || '')
  const [progress, setProgress] = useState(null)
  const [open, setOpen] = useState(null)
  useBackClose(open !== null, () => setOpen(null))
  const cameraRef = useRef(null)
  const pickRef = useRef(null)

  const load = useCallback(() => {
    api
      .get(endpoint)
      .then((r) => { setPhotos(r.data); setFailed(false) })
      .catch(() => setFailed(true))
  }, [endpoint])

  useEffect(() => { load() }, [load])

  // Esc يقفل الصورة المفتوحة
  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => e.key === 'Escape' && setOpen(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const upload = async (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    if (!files.length) return
    let done = 0
    for (let i = 0; i < files.length; i++) {
      setProgress(L.uploading(i + 1, files.length))
      try {
        const fd = new FormData()
        await appendImage(fd, files[i])
        if (stage) fd.append('stage', stage)
        const r = await api.post(endpoint, fd)
        setPhotos((p) => [...(p || []), r.data])
        done += 1
      } catch (err) {
        showToast(apiErrorMessage(err, L.error), 'error')
        break
      }
    }
    setProgress(null)
    if (done) showToast(L.uploaded(done))
  }

  const patch = async (photo, data) => {
    try {
      const r = await api.patch(`${endpoint}${photo.id}/`, data)
      setPhotos((p) => p.map((x) => (x.id === photo.id ? r.data : x)))
      setOpen((o) => (o?.id === photo.id ? r.data : o))
    } catch (err) {
      showToast(apiErrorMessage(err, L.error), 'error')
    }
  }

  const editCaption = async (photo) => {
    const text = await askText({ title: L.caption, label: L.caption, placeholder: L.captionHint, submitLabel: L.save })
    if (text === null || text === undefined) return
    patch(photo, { caption: text })
  }

  const remove = async (photo) => {
    if (!(await askConfirm(L.delConfirm, { tone: 'danger' }))) return
    try {
      await api.delete(`${endpoint}${photo.id}/`)
      setPhotos((p) => p.filter((x) => x.id !== photo.id))
      setOpen(null)
    } catch (err) {
      showToast(apiErrorMessage(err, L.error), 'error')
    }
  }

  if (failed) return null // مثلًا قبل ما الجدول يتعمل على السيرفر: منكسرش صفحة أمر الشغل

  const groups = stages
    ? stageKeys.map((k) => [k, stages[k], (photos || []).filter((p) => p.stage === k)]).filter(([, , list]) => list.length)
    : [['', '', photos || []]]

  return (
    <section className="mt-5 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-extrabold">{title}</h4>
        {photos?.length > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">{L.count(photos.length)}</span>}
      </div>

      <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 dark:border-slate-700">
      <p className="text-sm font-extrabold">{L.addTitle}</p>
      {stages && (
        <div className="mt-2">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.stageFor}</p>
          <div className="mt-1 flex flex-wrap gap-2" role="radiogroup">
            {stageKeys.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={stage === k}
                onClick={() => setStage(k)}
                className={`min-h-10 rounded-lg px-3 text-xs font-bold ${stage === k ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 dark:border-slate-700'}`}
              >
                {stages[k]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* capture بيفتح الكاميرا على طول في الموبايل؛ التاني بيفتح الاستوديو ويسمح بأكتر من صورة */}
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={upload} />
      <input ref={pickRef} type="file" accept="image/*" multiple className="hidden" onChange={upload} />
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
        <button
          type="button"
          disabled={!!progress}
          onClick={() => cameraRef.current?.click()}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-signal-500 px-4 text-sm font-bold text-white hover:bg-signal-600 disabled:opacity-50"
        >
          <FontAwesomeIcon icon={faCamera} /> {L.camera}
        </button>
        <button
          type="button"
          disabled={!!progress}
          onClick={() => pickRef.current?.click()}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-bold disabled:opacity-50 dark:border-slate-700"
        >
          <FontAwesomeIcon icon={faImages} /> {L.gallery}
        </button>
      </div>
      {progress && <p className="mt-2 text-sm font-bold text-plate-700 dark:text-band" role="status">{progress}</p>}
      </div>
      {photos?.length > 0 && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{L.manageHint}</p>}

      {photos && photos.length === 0 && !progress && (
        <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{L.empty}</p>
      )}
      {photos === null && !failed && <p className="mt-3 text-sm text-slate-500">...</p>}

      {groups.map(([k, label, list]) => (
        <div key={k || 'all'} className="mt-4">
          {label && <p className="mb-2 text-xs font-bold text-slate-600 dark:text-slate-300">{label} · {list.length}</p>}
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {list.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => setOpen(p)} className="group block w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <img src={p.thumb_url || p.url} alt={p.caption || ''} loading="lazy" decoding="async" className="aspect-square w-full object-cover transition group-hover:scale-105" />
                </button>
                {p.caption && <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{p.caption}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}

      {open && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] flex flex-col bg-slate-950" onClick={() => setOpen(null)}>
          <div className="flex items-center justify-between gap-2 p-3 text-white" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setOpen(null)} aria-label={L.close} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20">
              <FontAwesomeIcon icon={faXmark} />
            </button>
            <div className="flex gap-2">
              <button type="button" onClick={() => editCaption(open)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-white/10 px-3 text-sm font-bold hover:bg-white/20">
                <FontAwesomeIcon icon={faPen} /> {L.caption}
              </button>
              <button type="button" onClick={() => remove(open)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-red-600/80 px-3 text-sm font-bold hover:bg-red-600">
                <FontAwesomeIcon icon={faTrash} /> {L.del}
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-2">
            <img src={open.url} alt={open.caption || ''} className="max-h-full max-w-full object-contain" onClick={(e) => e.stopPropagation()} />
          </div>
          <div className="p-3 text-center text-white" onClick={(e) => e.stopPropagation()}>
            {open.caption && <p className="text-sm">{open.caption}</p>}
            {stages && (
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs">
                <span className="text-white/70">{L.moveTo}</span>
                {stageKeys.filter((k) => k !== open.stage).map((k) => (
                  <button key={k} type="button" onClick={() => patch(open, { stage: k })} className="min-h-9 rounded-lg bg-white/10 px-3 font-bold hover:bg-white/20">
                    {stages[k]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
