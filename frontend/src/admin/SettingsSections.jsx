import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import SettingsPanel from './SettingsPanel'
import SiteContentPanel from './SiteContentPanel'

// الإعدادات: قسم عام + قسم «نصوص الصفحة» (كان تبويب محتوى الموقع)
export default function SettingsSections({ initial = 'general' }) {
  const { i18n } = useTranslation()
  const ar = i18n.language === 'ar'
  const [section, setSection] = useState(initial)
  const items = [
    { key: 'general', label: ar ? 'عام' : 'General' },
    { key: 'pageText', label: ar ? 'نصوص الصفحة' : 'Page text' },
  ]
  return (
    <div>
      <div className="flex flex-wrap gap-2" role="tablist" aria-label={ar ? 'أقسام الإعدادات' : 'Settings sections'}>
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            role="tab"
            aria-selected={section === it.key}
            onClick={() => setSection(it.key)}
            className={`min-h-10 rounded-full px-4 py-2 text-sm font-bold transition ${
              section === it.key
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            {it.label}
          </button>
        ))}
      </div>
      {section === 'general' ? <SettingsPanel /> : <SiteContentPanel />}
    </div>
  )
}
