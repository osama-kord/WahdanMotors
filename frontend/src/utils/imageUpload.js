// تجهيز الصور قبل الرفع: التحويل والتصغير بيحصلوا في متصفح المستخدم مش على السيرفر،
// فالسيرفر بيستلم ملف WebP صغير (غالبًا 100–300 كيلو) ويحفظه زي ما هو من غير أي معالجة.

const MAX_SIDE = 1600 // أطول ضلع بالبكسل: كفاية لعرض كامل الشاشة
const QUALITY = 0.8

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality))

export async function prepareImage(file, { maxSide = MAX_SIDE, quality = QUALITY } = {}) {
  if (!(file instanceof Blob) || !file.type.startsWith('image/')) return file
  // الصور المتحركة والـ SVG بتبوظ لو اترسمت على canvas
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file

  let bitmap
  try {
    // from-image: بيلف الصورة حسب الـ EXIF عشان صور الموبايل متطلعش مقلوبة
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    return file // نوع المتصفح مش بيعرف يقراه (زي HEIC على كروم): نرفعه زي ما هو
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(bitmap, 0, 0, width, height)
  bitmap.close?.()

  let blob = await canvasToBlob(canvas, 'image/webp', quality)
  let ext = 'webp'
  // متصفحات قديمة (Safari قبل 17) بترجع PNG بدل WebP: JPEG أصغر بكتير للصور
  if (!blob || blob.type !== 'image/webp') {
    blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)
    ext = 'jpg'
  }
  if (!blob) return file
  // لو الأصل أصلًا أصغر ومن غير تصغير، مفيش داعي نبدّله
  if (scale === 1 && blob.size >= file.size && /image\/(webp|jpeg)/.test(file.type)) return file

  const base = (file.name || 'image').replace(/\.[^.]+$/, '') || 'image'
  return new File([blob], `${base}.${ext}`, { type: blob.type, lastModified: Date.now() })
}
