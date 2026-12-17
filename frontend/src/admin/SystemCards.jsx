import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const cardClass = 'mt-6 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'
const btnPrimary =
  'inline-flex items-center justify-center rounded-lg bg-plate-600 px-4 py-2 text-sm font-bold text-white hover:bg-plate-700 disabled:opacity-50'
const btnGhost =
  'inline-flex items-center justify-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'

const LINK_POLL_MS = 3000
const LINK_POLL_TRIES = 40 // دقيقتين

const N_T = {
  ar: {
    title: 'إشعارات الحجوزات على تيليجرام',
    intro: 'مع كل حجز جديد من الموقع هتوصلك رسالة على تيليجرام فيها اسم العميل ورقمه والموعد.',
    stepsTitle: 'أول مرة بس: اعمل بوت (دقيقتين)',
    steps: [
      'افتح تيليجرام وابحث عن @BotFather (عليه علامة زرقا).',
      'ابعتله /newbot واكتب اسم للبوت، مثلًا: وهدان موتورز.',
      'اكتب اسم مستخدم بالإنجليزي آخره bot، مثلًا: WahdanMotorsBot.',
      'هيبعتلك سطر طويل اسمه token. انسخه وحطه هنا.',
    ],
    tokenLabel: 'توكن البوت',
    saveToken: 'احفظ',
    bot: 'البوت',
    linked: 'الموبايلات اللي بيوصلها الإشعار',
    none: 'لسه مفيش موبايل متربط.',
    link: 'اربط موبايل',
    open: 'افتح تيليجرام ودوس Start',
    waiting: 'مستني تدوس Start في تيليجرام...',
    linkedOk: 'اتربط ✓ ووصلتلك رسالة على تيليجرام',
    notYet: 'لسه موصلش. دوس Start وجرّب تاني.',
    retry: 'دوست Start، اتأكد',
    test: 'ابعت رسالة تجربة',
    testOk: 'الرسالة اتبعتت ✓',
    testFail: 'الرسالة موصلتش. اتأكد إن الموبايل متربط.',
    remove: 'شيل',
    removeBot: 'غيّر البوت',
    removeBotConfirm: 'هتشيل البوت وكل الموبايلات المربوطة، والإشعارات هتقف. تكمّل؟',
    error: 'حصلت مشكلة، جرّب تاني',
  },
  en: {
    title: 'Booking alerts on Telegram',
    intro: 'Every new booking from the site sends you a Telegram message with the customer, phone and time.',
    stepsTitle: 'One-time setup: create a bot (2 minutes)',
    steps: [
      'Open Telegram and search for @BotFather (blue tick).',
      'Send /newbot and type a name, e.g. Wahdan Motors.',
      'Pick a username ending in bot, e.g. WahdanMotorsBot.',
      'It replies with a long token. Copy it here.',
    ],
    tokenLabel: 'Bot token',
    saveToken: 'Save',
    bot: 'Bot',
    linked: 'Phones receiving alerts',
    none: 'No phone linked yet.',
    link: 'Link a phone',
    open: 'Open Telegram and tap Start',
    waiting: 'Waiting for you to tap Start in Telegram...',
    linkedOk: 'Linked ✓ and a message was sent to Telegram',
    notYet: 'Not yet. Tap Start, then try again.',
    retry: 'I tapped Start, check',
    test: 'Send a test message',
    testOk: 'Message sent ✓',
    testFail: 'Not delivered. Make sure a phone is linked.',
    remove: 'Remove',
    removeBot: 'Change bot',
    removeBotConfirm: 'This removes the bot and every linked phone, and alerts stop. Continue?',
    error: 'Something went wrong, try again',
  },
}

// أوامر تيليجرام (/newbot و @BotFather) لازم تتعرض LTR جوّه الجملة العربي
function withLtrTokens(text) {
  return text.split(/([@/][A-Za-z_]+)/).map((part, i) =>
    i % 2 ? (
      <code key={i} dir="ltr" className="rounded bg-slate-100 px-1 font-mono text-[0.85em] dark:bg-slate-800">
        {part}
      </code>
    ) : (
      part
    ),
  )
}

function errText(err, fallback) {
  return err?.response?.data?.detail || fallback
}

export function NotifyCard() {
  const { i18n } = useTranslation()
  const t = N_T[i18n.language === 'ar' ? 'ar' : 'en']
  const [data, setData] = useState(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [linkUrl, setLinkUrl] = useState(null)
  const [polling, setPolling] = useState(false)
  const pollRef = useRef(null)

  useEffect(() => {
    api.get('/admin/notifications/').then((r) => setData(r.data)).catch(() => setData(null))
    return () => clearInterval(pollRef.current)
  }, [])

  const stopPolling = () => {
    clearInterval(pollRef.current)
    setPolling(false)
  }

  const check = useCallback(
    async (manual) => {
      try {
        const r = await api.post('/admin/notifications/telegram-link/check/')
        setData(r.data)
        if (r.data.linked) {
          stopPolling()
          setLinkUrl(null)
          showToast(t.linkedOk)
        } else if (manual) {
          showToast(t.notYet, 'error')
        }
      } catch (err) {
        if (manual) showToast(errText(err, t.error), 'error')
      }
    },
    [t],
  )

  if (!data) return null
  const tg = data.telegram

  const saveToken = async (e) => {
    e.preventDefault()
    if (!token.trim()) return
    setBusy(true)
    try {
      const r = await api.put('/admin/notifications/telegram-token/', { token: token.trim() })
      setData(r.data)
      setToken('')
    } catch (err) {
      showToast(errText(err, t.error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const startLink = async () => {
    setBusy(true)
    try {
      const r = await api.post('/admin/notifications/telegram-link/')
      setLinkUrl(r.data.url)
      // بنسأل السيرفر كل شوية لحد ما يدوس Start
      clearInterval(pollRef.current)
      let tries = 0
      setPolling(true)
      pollRef.current = setInterval(() => {
        tries += 1
        if (tries > LINK_POLL_TRIES) stopPolling()
        else check(false)
      }, LINK_POLL_MS)
    } catch (err) {
      showToast(errText(err, t.error), 'error')
    } finally {
      setBusy(false)
    }
  }

  const removeChat = async (id) => {
    const r = await api.delete(`/admin/notifications/telegram-chats/${encodeURIComponent(id)}/`)
    setData(r.data)
  }

  const removeBot = async () => {
    if (!(await askConfirm(t.removeBotConfirm))) return
    stopPolling()
    setLinkUrl(null)
    const r = await api.put('/admin/notifications/telegram-token/', { token: '' })
    setData(r.data)
  }

  const test = async () => {
    setBusy(true)
    try {
      const r = await api.post('/admin/notifications/test/')
      showToast(r.data.sent ? t.testOk : t.testFail, r.data.sent ? 'success' : 'error')
    } catch (err) {
      showToast(errText(err, t.error), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cardClass}>
      <h3 className="font-extrabold">{t.title}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.intro}</p>

      {!tg.has_token ? (
        <>
          <p className="mt-4 text-sm font-bold">{t.stepsTitle}</p>
          <ol className="mt-2 list-decimal space-y-1 ps-5 text-sm text-slate-600 dark:text-slate-300">
            {t.steps.map((s) => (
              <li key={s}>{withLtrTokens(s)}</li>
            ))}
          </ol>
          <form onSubmit={saveToken} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor="tg-token">
              {t.tokenLabel}
            </label>
            <input
              id="tg-token"
              dir="ltr"
              autoComplete="off"
              spellCheck={false}
              className={inputClass}
              placeholder="123456789:AA..."
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <button type="submit" disabled={busy || !token.trim()} className={btnPrimary}>
              {t.saveToken}
            </button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-4 text-sm">
            <span className="text-slate-500 dark:text-slate-400">{t.bot}: </span>
            <span dir="ltr" className="font-bold">
              @{tg.bot}
            </span>
          </p>

          <p className="mt-4 text-sm font-bold">{t.linked}</p>
          {tg.chats.length === 0 ? (
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.none}</p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {tg.chats.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span>📱 {c.name || c.id}</span>
                  <button type="button" onClick={() => removeChat(c.id)} className="text-xs font-bold text-red-600 hover:underline">
                    {t.remove}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {linkUrl && (
            <div className="mt-3 rounded-lg bg-plate-50 p-3 text-sm dark:bg-slate-800">
              <a href={linkUrl} target="_blank" rel="noreferrer" className="font-bold text-plate-700 underline dark:text-plate-300">
                {t.open} ↗
              </a>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-slate-500 dark:text-slate-400">
                {polling && <span>{t.waiting}</span>}
                <button type="button" onClick={() => check(true)} className="font-bold text-slate-700 underline dark:text-slate-200">
                  {t.retry}
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={startLink} disabled={busy} className={btnPrimary}>
              {t.link}
            </button>
            {tg.chats.length > 0 && (
              <button type="button" onClick={test} disabled={busy} className={btnGhost}>
                {t.test}
              </button>
            )}
            <button type="button" onClick={removeBot} className="ms-auto text-xs font-bold text-slate-500 hover:underline">
              {t.removeBot}
            </button>
          </div>
        </>
      )}
    </div>
  )
}

const B_T = {
  ar: {
    title: 'النسخ الاحتياطية',
    intro:
      'كل بيانات الموقع (الحجوزات والعملاء والفواتير والمخزون) بيتعمل لها نسخة على السيرفر كل يوم لوحدها، وبنحتفظ بآخر {keep} نسخة.',
    advice: 'حمّل نسخة على جهازك مرة في الأسبوع واحفظها في مكان تاني (زي Google Drive)، عشان لو السيرفر نفسه حصله حاجة.',
    last: 'آخر نسخة تلقائية',
    never: 'لسه متعملتش',
    count: (n) => `${n} نسخة محفوظة على السيرفر`,
    download: 'حمّل نسخة دلوقتي',
  },
  en: {
    title: 'Backups',
    intro: 'All site data (bookings, customers, invoices, stock) is backed up on the server every day; the last {keep} are kept.',
    advice: 'Download a copy weekly and keep it somewhere else (e.g. Google Drive) in case the server itself fails.',
    last: 'Last automatic backup',
    never: 'None yet',
    count: (n) => `${n} backup(s) on the server`,
    download: 'Download a backup now',
  },
}

export function BackupCard() {
  const { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  const t = B_T[ar ? 'ar' : 'en']
  const [data, setData] = useState(null)

  useEffect(() => {
    api.get('/admin/backups/').then((r) => setData(r.data)).catch(() => setData(null))
  }, [])

  if (!data) return null
  const latest = data.backups[0]
  const when = latest
    ? new Date(latest.at).toLocaleString(ar ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : t.never

  return (
    <div className={cardClass}>
      <h3 className="font-extrabold">{t.title}</h3>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.intro.replace('{keep}', data.keep)}</p>
      <p className="mt-3 text-sm">
        <span className="text-slate-500 dark:text-slate-400">{t.last}: </span>
        <span className="font-bold">{when}</span>
        {data.backups.length > 0 && <span className="text-slate-500 dark:text-slate-400"> · {t.count(data.backups.length)}</span>}
      </p>
      <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{t.advice}</p>
      <a href="/api/admin/backups/download/" download className={`${btnPrimary} mt-4`}>
        {t.download}
      </a>
    </div>
  )
}
