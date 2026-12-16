import { useTranslation } from 'react-i18next'
import logo from '../assets/logo.webp'
import logoOnDark from '../assets/logo-on-dark.webp'

/*
  لوجو المركز. الخطوط الغامقة في اللوجو بتختفي على الخلفيات الغامقة،
  فعندنا نسخة تانية الخطوط دي فيها فاتحة:
  - onDark: الخلفية غامقة دايمًا (الفوتر، سايدبار لوحة التحكم) → النسخة الفاتحة على طول.
  - من غيرها: النسخة العادية، وفي الوضع الليلي بتتبدل للنسخة الفاتحة.
*/
export default function BrandLogo({ size = 'md', onDark = false, className = '' }) {
  const { t } = useTranslation()
  const h = size === 'lg' ? 'h-16' : 'h-12'
  const img = (src, extra = '') => (
    <img src={src} alt={t('brand')} width="431" height="144" decoding="async" draggable="false" className={`${h} w-auto select-none ${extra}`} />
  )
  if (onDark) return <span className={`inline-flex ${className}`}>{img(logoOnDark)}</span>
  return (
    <span className={`inline-flex ${className}`}>
      {img(logo, 'dark:hidden')}
      {/* واحدة بس اللي ظاهرة في كل وضع، فقارئ الشاشة بيقرا الاسم مرة واحدة */}
      {img(logoOnDark, 'hidden dark:block')}
    </span>
  )
}
