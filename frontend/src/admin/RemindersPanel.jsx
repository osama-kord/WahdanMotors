import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { waLink } from '../utils/whatsapp'

export default function RemindersPanel() {
  const { t } = useTranslation()
  const [items, setItems] = useState([])
  const [state, setState] = useState('loading')
  const [sending, setSending] = useState({})

  const load = useCallback(() => {
    api
      .get('/admin/reminders/?days=30')
      .then((res) => {
        setItems(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const reminderMsg = (c) =>
    t('reminders.msg', {
      name: c.name,
      car: `${c.car_type} ${c.car_model}`,
      date: c.next_maintenance_date,
    })

  const sendDirect = async (c) => {
    setSending({ ...sending, [c.id]: true })
    try {
      await api.post('/admin/send-whatsapp/', {
        phone: c.phone,
        message: reminderMsg(c),
      })
      window.alert(t('reminders.sent'))
    } catch {
      window.alert(t('reminders.sendError'))
    } finally {
      const next = { ...sending }
      delete next[c.id]
      setSending(next)
    }
  }

  return (
    <div>
      <p className="mt-4 text-slate-600 dark:text-slate-300">{t('reminders.subtitle')}</p>

      {state === 'loading' && <p className="mt-8 text-slate-500">{t('admin.loading')}</p>}
      {state === 'error' && <p className="mt-8 text-red-500">{t('admin.error')}</p>}
      {state === 'ready' && items.length === 0 && (
        <p className="mt-8 text-slate-500">{t('reminders.empty')}</p>
      )}

      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((c) => (
          <div
            key={c.id}
            className={`rounded-2xl border p-5 ${
              c.overdue
                ? 'border-red-300 bg-red-50 dark:border-red-900 dark:bg-red-950'
                : 'border-yellow-300 bg-yellow-50 dark:border-yellow-900 dark:bg-yellow-950'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold">{c.name}</h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  c.overdue
                    ? 'bg-red-600 text-white'
                    : 'bg-yellow-500 text-white'
                }`}
              >
                {c.overdue ? t('reminders.overdue') : t('reminders.dueSoon')}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              {c.car_type} {c.car_model}
            </p>
            <p className="mt-2 text-sm">
              {t('reminders.dueDate')}: <span dir="ltr" className="font-bold">{c.next_maintenance_date}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={waLink(c.phone, reminderMsg(c))}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-green-700"
              >
                {t('reminders.openWhatsApp')}
              </a>
              <button
                disabled={sending[c.id]}
                onClick={() => sendDirect(c)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700 disabled:opacity-50"
              >
                {sending[c.id] ? t('admin.sending') : t('reminders.sendDirect')}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
