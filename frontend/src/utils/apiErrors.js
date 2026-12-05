const LABELS = {
  name_ar: 'الاسم بالعربي', name_en: 'الاسم بالإنجليزي', title_ar: 'العنوان بالعربي', title_en: 'العنوان بالإنجليزي',
  price: 'السعر', duration_minutes: 'المدة', cost_price: 'سعر التكلفة', sale_price: 'سعر البيع',
  reorder_level: 'حد إعادة الطلب', stock_qty: 'الرصيد', code: 'الكود', plate_number: 'اللوحة', phone: 'الموبايل',
  name: 'الاسم', make: 'الماركة', model: 'الموديل', video_url: 'رابط الفيديو', image: 'الصورة', sort_order: 'الترتيب',
  address: 'العنوان', map_url: 'رابط الخريطة',
}

// بيرجّع أوضح رسالة من رد الـ API: detail أو أول خطأ في حقل (مع اسم الحقل)
export function apiErrorMessage(err, fallback) {
  const data = err?.response?.data
  if (!data || typeof data !== 'object') {
    // no readable body: tell the user whether the server broke or the network did
    const code = err?.response?.status
    return code >= 500 ? `${fallback} (${code})` : fallback
  }
  if (typeof data.detail === 'string') return data.detail
  for (const [key, val] of Object.entries(data)) {
    if (key === 'duplicate_vehicle' || key === 'duplicate_customer') continue
    const msg = Array.isArray(val) ? val[0] : typeof val === 'string' ? val : null
    if (!msg || typeof msg !== 'string') continue
    const label = LABELS[key]
    // لو الرسالة أصلًا بتسمّي الحقل، منكرّرهوش
    return label && !msg.includes(label.split(' ')[0]) ? `${label}: ${msg}` : msg
  }
  return fallback
}
