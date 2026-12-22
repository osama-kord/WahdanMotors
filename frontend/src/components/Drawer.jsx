import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { askConfirm } from './ActionSheet'
import { useBackClose } from '../utils/backStack'

// One way to add or edit a record anywhere in the admin: a panel that slides in from the
// side on desktop and takes the whole screen on mobile. The list behind it stays put.
//
//   <Drawer open={showForm} onClose={close} title="قطعة جديدة" onSubmit={submit}
//           footer={<><button type="submit">حفظ</button>…</>}>
//     <div className="grid gap-4 sm:grid-cols-2"><Field label="الكود">…</Field></div>
//   </Drawer>
//
// Esc, the close button or a click outside closes it; if anything was typed it asks first.

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const isAr = () => (document.documentElement.lang || 'ar').startsWith('ar')

export default function Drawer({ open, onClose, title, description, onSubmit, footer, children }) {
  const panelRef = useRef(null)
  const dirty = useRef(false)
  const asking = useRef(false)
  const closeRef = useRef(null)
  const titleId = useId()

  // Keep the latest close handler without re-running the open effect on every render.
  // بيرجّع true لو اتقفل، false لو المستخدم اختار يكمّل الكتابة
  const requestClose = async () => {
    if (asking.current) return false
    if (dirty.current) {
      asking.current = true
      const ok = await askConfirm(isAr() ? 'فيه بيانات اتكتبت ومتحفظتش. تقفل من غير حفظ؟' : 'You have unsaved changes. Close without saving?', {
        title: isAr() ? 'تقفل من غير حفظ؟' : 'Discard changes?',
        confirmLabel: isAr() ? 'اقفل من غير حفظ' : 'Discard',
        cancelLabel: isAr() ? 'كمّل الكتابة' : 'Keep editing',
        tone: 'danger',
      })
      asking.current = false
      if (!ok) return false
    }
    onClose()
    return true
  }
  useLayoutEffect(() => {
    closeRef.current = requestClose
  })
  // زرار الرجوع بيقفل الفورم (وبيسأل الأول لو فيه كتابة متحفظتش)
  useBackClose(open, () => closeRef.current?.().then((closed) => (closed ? undefined : false)))

  useEffect(() => {
    if (!open) return undefined
    dirty.current = false
    const opener = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const t = setTimeout(() => {
      const panel = panelRef.current
      if (!panel) return
      const first = panel.querySelector('[data-drawer-body] input:not([type="checkbox"]):not([type="file"]), [data-drawer-body] select, [data-drawer-body] textarea')
      // On phones the keyboard would cover half the form, so focus the panel itself there.
      if (first && window.matchMedia('(min-width: 1024px)').matches) first.focus({ preventScroll: true })
      else panel.focus({ preventScroll: true })
    }, 50)

    const onKey = (e) => {
      if (document.querySelector('[data-sheet-host]')) return
      if (e.key === 'Escape') {
        e.preventDefault()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab' || !panelRef.current) return
      const items = [...panelRef.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus({ preventScroll: true })
    }
  }, [open])

  if (!open) return null

  const ar = isAr()
  const Body = onSubmit ? 'form' : 'div'
  const markDirty = () => {
    dirty.current = true
  }

  return createPortal(
    <div className="no-print fixed inset-0 z-[60] flex justify-end" data-drawer>
      <div
        aria-hidden="true"
        className="drawer-fade absolute inset-0 bg-slate-950/45"
        onMouseDown={requestClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className="drawer-slide relative flex h-full w-full flex-col bg-white shadow-2xl outline-none lg:max-w-xl dark:bg-slate-900"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-950 dark:text-white">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label={ar ? 'اقفل' : 'Close'}
            className="-me-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-2xl leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>
        <Body
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={onSubmit}
          onInput={markDirty}
          onChange={markDirty}
        >
          <div data-drawer-body className="flex-1 overflow-y-auto overscroll-contain px-5 py-5">
            {children}
          </div>
          {footer && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-800 dark:bg-slate-950/40">
              {footer}
            </div>
          )}
        </Body>
      </div>
    </div>,
    document.body,
  )
}

// A form field with a label that stays visible while typing, and an optional hint under it.
export function Field({ label, hint, required, className = '', children }) {
  return (
    <label className={`grid content-start gap-1.5 ${className}`}>
      <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
        {label}
        {required && <span aria-hidden="true" className="ms-0.5 text-red-600 dark:text-red-400">*</span>}
      </span>
      {children}
      {hint && <span className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  )
}
