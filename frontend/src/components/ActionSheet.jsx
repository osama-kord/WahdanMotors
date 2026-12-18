import { useEffect, useRef, useState } from 'react'
import { showToast } from './Toast'
import { useBackClose } from '../utils/backStack'

// Short actions (a confirm, a reason, an amount) open as a bottom sheet on mobile and a
// centred modal on desktop. Used instead of the browser's confirm() / prompt() / alert().
//
//   if (!(await askConfirm('...'))) return
//   const reason = await askText({ title: '...', label: '...' })      // null when cancelled
//   await openSheet({ title, fields, submitLabel, onSubmit })         // null when cancelled
//
// onSubmit(values) may throw { fieldErrors: { name: 'message' } } to put an error next to a
// field, or any other error to show a toast. The sheet stays open until it succeeds or is cancelled.

let show = null

const isAr = () => (document.documentElement.lang || 'ar').startsWith('ar')
const DANGER = /حذف|هيتحذف|تشيل|مسح|ملغ|إلغاء|delete|remove|void|cancel this/i

export function openSheet(spec) {
  return new Promise((resolve) => {
    if (!show) {
      resolve(null)
      return
    }
    show({ ...spec, resolve })
  })
}

export async function askConfirm(message, opts = {}) {
  const ar = isAr()
  const res = await openSheet({
    title: opts.title || (ar ? 'تأكيد' : 'Please confirm'),
    description: message,
    fields: [],
    tone: opts.tone || (DANGER.test(String(message)) ? 'danger' : 'primary'),
    submitLabel: opts.confirmLabel || (ar ? 'تأكيد' : 'Confirm'),
    cancelLabel: opts.cancelLabel,
    onSubmit: async () => true,
  })
  return res === true
}

export async function askText({ title, label, description, placeholder = '', optional = true, submitLabel, tone = 'primary', multiline = false }) {
  const ar = isAr()
  const res = await openSheet({
    title,
    description,
    tone,
    submitLabel: submitLabel || (ar ? 'تأكيد' : 'Confirm'),
    fields: [{ name: 'value', label: label + (optional ? (ar ? ' (اختياري)' : ' (optional)') : ''), type: multiline ? 'textarea' : 'text', placeholder, required: !optional }],
    onSubmit: async (v) => ({ value: String(v.value || '').trim() }),
  })
  return res ? res.value : null
}

const inputClass =
  'w-full rounded-xl border bg-white px-3 py-2.5 text-base outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 sm:text-sm dark:bg-slate-900 dark:text-white'

export default function SheetHost() {
  const [spec, setSpec] = useState(null)
  const [values, setValues] = useState({})
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const panelRef = useRef(null)

  useEffect(() => {
    show = (next) => {
      const initial = {}
      for (const f of next.fields || []) initial[f.name] = f.defaultValue ?? ''
      setValues(initial)
      setErrors({})
      setBusy(false)
      setSpec(next)
    }
    return () => {
      show = null
    }
  }, [])

  const close = (result = null) => {
    if (!spec) return
    spec.resolve(result)
    setSpec(null)
  }
  // زرار الرجوع = إلغاء (إلا لو بيحفظ دلوقتي)
  useBackClose(Boolean(spec), () => {
    if (busy) return false
    close(null)
    return undefined
  })

  useEffect(() => {
    if (!spec) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) close(null)
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const t = setTimeout(() => {
      const el = panelRef.current?.querySelector('input, select, textarea')
      if (el && window.matchMedia('(min-width: 640px)').matches) el.focus({ preventScroll: true })
    }, 60)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      clearTimeout(t)
    }
  })

  if (!spec) return null
  const ar = isAr()
  const danger = spec.tone === 'danger'

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const next = {}
    for (const f of spec.fields || []) {
      if (f.required && String(values[f.name] ?? '').trim() === '') next[f.name] = ar ? 'الحقل ده مطلوب' : 'This field is required'
    }
    if (Object.keys(next).length) {
      setErrors(next)
      return
    }
    setBusy(true)
    try {
      const result = await spec.onSubmit(values)
      close(result ?? true)
    } catch (err) {
      setBusy(false)
      if (err?.fieldErrors) {
        setErrors(err.fieldErrors)
      } else {
        setErrors({})
        showToast(err?.message || (ar ? 'حصلت مشكلة، جرّب تاني' : 'Something went wrong, try again'), 'error')
      }
    }
  }

  return (
    <div
      data-sheet-host
      className="no-print fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/55 sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) close(null)
      }}
      onTouchStart={(e) => {
        if (e.target === e.currentTarget && !busy) close(null)
      }}
    >
      <form
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={spec.title}
        onSubmit={submit}
        noValidate
        className="sheet-panel max-h-[90dvh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl dark:bg-slate-900"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden dark:bg-slate-700" aria-hidden="true" />
        <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{spec.title}</h3>
        {spec.description && <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{spec.description}</p>}

        {(spec.fields || []).length > 0 && (
          <div className="mt-4 grid gap-3">
            {spec.fields.map((f) => {
              const id = `sheet-${f.name}`
              const err = errors[f.name]
              const common = {
                id,
                name: f.name,
                value: values[f.name] ?? '',
                onChange: (e) => {
                  setValues({ ...values, [f.name]: e.target.value })
                  if (err) setErrors({ ...errors, [f.name]: undefined })
                },
                'aria-invalid': err ? 'true' : undefined,
                'aria-describedby': err ? `${id}-err` : undefined,
                className: `${inputClass} ${err ? 'border-red-500 focus:border-red-500 focus:ring-red-200' : 'border-slate-300 dark:border-slate-700'}`,
              }
              return (
                <div key={f.name}>
                  <label htmlFor={id} className="mb-1 block text-sm font-bold text-slate-700 dark:text-slate-200">{f.label}</label>
                  {f.type === 'select' ? (
                    <select {...common}>
                      {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === 'textarea' ? (
                    <textarea rows={3} placeholder={f.placeholder} {...common} />
                  ) : (
                    <input
                      type={f.type === 'number' ? 'number' : 'text'}
                      inputMode={f.type === 'number' ? 'decimal' : undefined}
                      step={f.step}
                      min={f.min}
                      placeholder={f.placeholder}
                      {...common}
                    />
                  )}
                  {f.hint && !err && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{f.hint}</p>}
                  {err && <p id={`${id}-err`} className="mt-1 text-xs font-bold text-red-600 dark:text-red-400">{err}</p>}
                </div>
              )
            })}
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={() => close(null)}
            className="min-h-11 rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {spec.cancelLabel || (ar ? 'إلغاء' : 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={busy}
            className={`min-h-11 rounded-xl px-5 py-2.5 text-sm font-bold disabled:opacity-60 ${
              danger ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-signal-500 text-white hover:bg-signal-600'
            }`}
          >
            {busy ? '…' : spec.submitLabel || (ar ? 'تأكيد' : 'Confirm')}
          </button>
        </div>
      </form>
    </div>
  )
}
