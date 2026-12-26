import { useEffect, useState } from 'react'
import i18n from '../i18n'
import { loadSiteInfo } from './siteInfo'

// الصور الثابتة في الموقع. القيمة: لينك صورة مرفوعة، أو HIDDEN، أو null (الصورة الأصلية اللي في الكود).
// المفاتيح هي نفسها SiteContent::IMAGE_SLOTS في السيرفر.
export const HIDDEN = 'hidden'

// السيرفر بيحطها جوه الصفحة، عشان الصورة الأصلية متظهرش لحظة قبل اللي اتغيرت
function fromPage() {
  try {
    return JSON.parse(document.getElementById('site-images')?.textContent || '{}')
  } catch {
    return {}
  }
}

let latest = fromPage()

export function useSiteImages() {
  const [images, setImages] = useState(latest)
  useEffect(() => {
    let alive = true
    const load = () =>
      loadSiteInfo(i18n.language === 'ar' ? 'ar' : 'en').then((d) => {
        if (!d?.content?.images) return
        latest = d.content.images
        if (alive) setImages(latest)
      })
    load()
    window.addEventListener('site-info-change', load)
    return () => {
      alive = false
      window.removeEventListener('site-info-change', load)
    }
  }, [])
  return images
}
