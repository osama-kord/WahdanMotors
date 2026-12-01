import { useTranslation } from 'react-i18next'
import Gallery from '../components/Gallery'
import LocationMap from '../components/LocationMap'

export default function Contact() {
  const { t } = useTranslation()
  return (
    <section className="mx-auto max-w-6xl px-4 py-12">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        <div className="lg:w-1/2">
          <h1 className="text-3xl font-black mb-4">{t('contact.title')}</h1>
          <p className="mb-6 text-slate-600 dark:text-slate-300">
            {t('contact.subtitle')}
          </p>
          <LocationMap />
        </div>
        <div className="lg:w-1/2">
          <Gallery />
        </div>
      </div>
    </section>
  )
}
