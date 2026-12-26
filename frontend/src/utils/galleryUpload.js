import api from '../api/client'
import { appendImage } from './imageUpload'

export const DEFAULT_TITLE = { ar: 'صورة من المركز', en: 'Photo from the center' }

/**
 * بيرفع كذا صورة للمعرض، واحدة ورا التانية (أخف على الموبايل وعلى السيرفر).
 * لو صورة فشلت الباقي بيكمّل، والفاشل بيرجع في failed عشان يتجرّب تاني.
 */
export async function uploadGalleryPhotos(files, { titleAr = '', titleEn = '', isActive = true, onProgress } = {}) {
  const added = []
  const failed = []
  let error = null
  for (const [i, file] of files.entries()) {
    onProgress?.(i + 1, files.length)
    try {
      const fd = new FormData()
      fd.append('kind', 'photo')
      fd.append('title_ar', titleAr.trim() || DEFAULT_TITLE.ar)
      fd.append('title_en', titleEn.trim() || (titleAr.trim() ? '' : DEFAULT_TITLE.en))
      fd.append('is_active', isActive)
      await appendImage(fd, file)
      added.push((await api.post('/admin/gallery/', fd)).data)
    } catch (err) {
      failed.push(file)
      error ||= err
    }
  }
  return { added, failed, error }
}
