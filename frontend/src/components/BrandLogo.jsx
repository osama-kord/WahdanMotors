import { useTranslation } from 'react-i18next'
import logo from '../assets/logo.webp'
import logoOnDark from '../assets/logo-on-dark.webp'
import { useSiteImages } from '../utils/siteImages'

/*
  لوجو المركز. الخطوط الغامقة في اللوجو بتختفي على الخلفيات الغامقة،
  فعندنا نسخة تانية الخطوط دي فيها فاتحة:
  - onDark: الخلفية غامقة دايمًا (الفوتر، سايدبار لوحة التحكم) → النسخة الفاتحة على طول.
  - من غيرها: النسخة العادية، وفي الوضع الليلي بتتبدل للنسخة الفاتحة.
*/
export default function BrandLogo({ size = 'md', onDark = false, className = '' }) {
  const { t } = useTranslation()
  const images = useSiteImages() // المرفوع من «صور الموقع»
  const light = images.logo || logo
  const dark = images.logo_dark || images.logo || logoOnDark
  const h = size === 'lg' ? 'h-16' : 'h-12'
  const img = (src, extra = '') => (
    <img src={src} alt={t('brand')} width="431" height="144" decoding="async" draggable="false" className={`${h} w-auto max-w-56 select-none object-contain ${extra}`} />
  )
  if (onDark) return <span className={`inline-flex ${className}`}>{img(dark)}</span>
  return (
    <span className={`inline-flex ${className}`}>
      {img(light, 'dark:hidden')}
      {/* واحدة بس اللي ظاهرة في كل وضع، فقارئ الشاشة بيقرا الاسم مرة واحدة */}
      {img(dark, 'hidden dark:block')}
    </span>
  )
}
