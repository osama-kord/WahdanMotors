import { useTranslation } from 'react-i18next'
import Gallery from '../components/Gallery'
import LocationMap from '../components/LocationMap'

export default function Contact() {
  const { t } = useTranslation()
  return (
    <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14">
      <div className="flex flex-col gap-8 items-start">
        <div className="w-full max-w-2xl">
          <h1 className="mb-2 text-3xl font-extrabold text-slate-950 sm:text-4xl dark:text-white">{t('contact.title')}</h1>
          <p className="mb-6 text-slate-600 dark:text-slate-300">
            {t('contact.subtitle')}
          </p>
          <LocationMap />
        </div>
        <Gallery />
      </div>
    </section>
  )
}
