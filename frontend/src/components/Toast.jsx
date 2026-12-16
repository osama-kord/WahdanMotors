import { useEffect, useState } from 'react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCircleCheck, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'

// توست بسيط: أي إجراء بيتم على طول في الواجهة، والرسالة دي بتأكد للمستخدم
// إن الحفظ حصل (أو إنه فشل) من غير ما يفضل مستني السيرفر.

let push = null
let seq = 0

export function showToast(message, type = 'success') {
  if (push) push({ id: (seq += 1), message, type })
}

export default function ToastHost() {
  const [items, setItems] = useState([])

  useEffect(() => {
    push = (toast) => {
      setItems((list) => [...list, toast])
      setTimeout(() => {
        setItems((list) => list.filter((item) => item.id !== toast.id))
      }, toast.type === 'error' ? 5000 : 3200)
    }
    return () => {
      push = null
    }
  }, [])

  if (items.length === 0) return null

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ paddingTop: 'env(safe-area-inset-top)' }}
      className="no-print pointer-events-none fixed inset-x-0 top-4 z-[90] flex flex-col items-center gap-2 px-4"
    >
      {items.map((item) => (
        <div
          key={item.id}
          className={`toast-in pointer-events-auto flex max-w-sm items-start gap-2 rounded-2xl px-5 py-3 text-sm font-bold text-white shadow-2xl ${
            item.type === 'error' ? 'bg-red-600' : 'bg-slate-900 dark:bg-slate-800'
          }`}
        >
          <FontAwesomeIcon
            icon={item.type === 'error' ? faTriangleExclamation : faCircleCheck}
            className={item.type === 'error' ? 'text-white' : 'text-signal-400'}
          />
          <span>{item.message}</span>
        </div>
      ))}
    </div>
  )
}
