import { useTranslation } from 'react-i18next'

export default function Placeholder({ textKey }) {
  const { t } = useTranslation()
  return (
    <section className="mx-auto max-w-6xl px-4 py-24 text-center">
      <p className="text-xl font-semibold text-slate-500 dark:text-slate-400">{t(textKey)}</p>
    </section>
  )
}