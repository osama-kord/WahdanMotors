import { useState } from 'react'

// صندوق عرض كود الاستعادة مرة واحدة، مع زرار نسخ.
export default function RecoveryCodeBox({ code, L }) {
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      const area = document.createElement('textarea')
      area.value = code
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  return (
    <div className="rounded-2xl border border-signal-300 bg-signal-50 p-4 dark:border-signal-700 dark:bg-signal-950/40">
      <p className="text-sm font-extrabold text-signal-900 dark:text-signal-200">{L.title}</p>
      <p
        dir="ltr"
        className="mt-2 flex select-all flex-wrap justify-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-3 font-mono text-base font-extrabold tracking-wider text-slate-900 sm:text-lg dark:bg-slate-900 dark:text-white"
      >
        {code.split('-').map((group, index) => (
          <span key={index} className="whitespace-nowrap">
            {group}
          </span>
        ))}
      </p>
      <div className="mt-3">
        <button
          type="button"
          onClick={copy}
          className="rounded-lg bg-signal-500 px-4 py-2 text-sm font-bold text-white hover:bg-signal-600"
        >
          {copied ? L.copied : L.copy}
        </button>
      </div>
      <p className="mt-2 text-xs font-semibold leading-relaxed text-signal-900 dark:text-signal-200">{L.warning}</p>
    </div>
  )
}
