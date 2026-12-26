// تجهيز الصور قبل الرفع: التصغير والتحويل لـ WebP بيحصلوا في متصفح المستخدم مش على السيرفر،
// فالسيرفر بيستلم ملف صغير (غالبًا 100–300 كيلو) ويحفظه زي ما هو من غير أي معالجة.
// إعادة الرسم على canvas بتشيل كمان بيانات EXIF، ومنها مكان التصوير (GPS).

const MAX_SIDE = 1600 // أطول ضلع للصورة الكبيرة: كفاية لعرض كامل الشاشة
const QUALITY = 0.8
const THUMB_SIDE = 480 // المصغّرة: للقوايم والمربعات الصغيرة (غالبًا 15–35 كيلو)
const THUMB_QUALITY = 0.7

const canvasToBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality))

/** بيفك الصورة لحاجة نقدر نرسمها. null لو المتصفح مش عارف يقراها خالص. */
async function decode(file) {
  try {
    // from-image: بيلف الصورة حسب الـ EXIF عشان صور الموبايل متطلعش مقلوبة
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { src: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close?.() }
  } catch {
    // طريقة تانية: بعض المتصفحات بتقرا أنواع (زي HEIC على Safari) بـ <img> ومش بـ createImageBitmap
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.decoding = 'async'
      img.src = url
      await img.decode()
      return { src: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
    } catch {
      URL.revokeObjectURL(url)
      return null
    }
  }
}

// crop: [عرض، طول] بيقص من النص على المقاس بالظبط. type: نوع ثابت بدل WebP.
// keepAlpha: الشفافية تفضل (اللوجو) حتى في المتصفحات اللي مبتعملش WebP.
async function encode(decoded, maxSide, quality, { crop, type, keepAlpha } = {}) {
  if (crop) {
    const [w, h] = crop
    const k = Math.max(w / decoded.width, h / decoded.height)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff' // JPEG مفيهوش شفافية، ومن غير ده الخلفية بتبقى سودا
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(decoded.src, (w - decoded.width * k) / 2, (h - decoded.height * k) / 2, decoded.width * k, decoded.height * k)
    const blob = await canvasToBlob(canvas, type, quality)
    return blob ? { blob, scaled: true } : null
  }
  const scale = Math.min(1, maxSide / Math.max(decoded.width, decoded.height))
  const width = Math.max(1, Math.round(decoded.width * scale))
  const height = Math.max(1, Math.round(decoded.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').drawImage(decoded.src, 0, 0, width, height)
  let blob = await canvasToBlob(canvas, 'image/webp', quality)
  // متصفحات قديمة (Safari قبل 17) بترجع PNG بدل WebP: JPEG أصغر بكتير للصور
  if (!blob || (blob.type !== 'image/webp' && !keepAlpha)) blob = await canvasToBlob(canvas, 'image/jpeg', Math.min(0.85, quality + 0.02))
  canvas.width = 0 // نفضّي ذاكرة الـ canvas بدري على الموبايلات الضعيفة
  return blob ? { blob, scaled: scale < 1 } : null
}

const baseName = (file) => (file.name || 'image').replace(/\.[^.]+$/, '') || 'image'
const toFile = (blob, name) =>
  new File([blob], `${name}.${{ 'image/webp': 'webp', 'image/png': 'png' }[blob.type] || 'jpg'}`, { type: blob.type, lastModified: Date.now() })

function skip(file) {
  if (!(file instanceof Blob) || !file.type.startsWith('image/')) return true
  // الصور المتحركة والـ SVG بتبوظ لو اترسمت على canvas
  return file.type === 'image/gif' || file.type === 'image/svg+xml'
}

/** الصورة الكبيرة بس (للصور اللي بتتعرض لوحدها، زي صورة قسم الفحص أو العرض). */
export async function prepareImage(file, { maxSide = MAX_SIDE, quality = QUALITY, ...opts } = {}) {
  if (skip(file)) return file
  const decoded = await decode(file)
  if (!decoded) return file // المتصفح مش عارف يقراها: نرفعها زي ما هي والسيرفر يقرر
  try {
    const out = await encode(decoded, maxSide, quality, opts)
    if (!out) return file
    // WebP أصلًا صغير ومن غير تصغير: نسيبه (WebP مفيهوش GPS من الكاميرا)
    if (!out.scaled && file.type === 'image/webp' && out.blob.size >= file.size) return file
    return toFile(out.blob, baseName(file))
  } finally {
    decoded.close()
  }
}

/**
 * الصورة الكبيرة + نسخة مصغّرة للقوايم، من فك واحد للصورة.
 * thumb بيبقى null لو مقدرناش نعمله؛ السيرفر ساعتها بيعرض الكبيرة مكانه.
 */
export async function prepareImageWithThumb(file) {
  if (skip(file)) return { image: file, thumb: null }
  const decoded = await decode(file)
  if (!decoded) return { image: file, thumb: null }
  try {
    const main = await encode(decoded, MAX_SIDE, QUALITY)
    const small = await encode(decoded, THUMB_SIDE, THUMB_QUALITY)
    const name = baseName(file)
    return {
      image: main ? toFile(main.blob, name) : file,
      // المصغّرة لازم تبقى نفس نوع الكبيرة عشان السيرفر يلاقيها بنفس الاسم
      thumb: main && small && small.blob.type === main.blob.type ? toFile(small.blob, `${name}_t`) : null,
    }
  } finally {
    decoded.close()
  }
}

/** بيضيف الصورة ومصغّرتها لـ FormData. */
export async function appendImage(fd, file, field = 'image', thumbField = 'thumb') {
  const { image, thumb } = await prepareImageWithThumb(file)
  fd.append(field, image)
  if (thumb) fd.append(thumbField, thumb)
}
