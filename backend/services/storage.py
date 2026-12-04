"""تخزين صور المعرض: نقطة واحدة نبدّل منها المزوّد (Cloudinary أو R2).

الصور مابتتخزنش على السيرفر. اللي بيتحفظ في قاعدة البيانات هو المعرّف
والروابط والأبعاد بس. لحد ما يتحدد المزوّد ويتظبط حسابه، الرفع بيرجع
StorageNotConfigured والواجهة بتعرض رسالة واضحة.

لتوصيل مزوّد: اضبط GALLERY_STORAGE في الإعدادات واكتب دالتين في BACKENDS:
    upload(file) -> {'public_id', 'url', 'thumb_url', 'width', 'height'}
    delete(public_id) -> None
"""
from django.conf import settings

ALLOWED_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_BYTES = 10 * 1024 * 1024


class StorageNotConfigured(Exception):
    pass


class StorageError(Exception):
    pass


BACKENDS = {}  # 'cloudinary': (upload, delete)  — لسه مش متوصّل


def _backend():
    name = getattr(settings, 'GALLERY_STORAGE', '') or ''
    if name not in BACKENDS:
        raise StorageNotConfigured(name)
    return BACKENDS[name]


def upload_image(file):
    """يرفع الصورة للمزوّد ويرجّع بياناتها. بيتحقق من النوع والحجم الأول."""
    if getattr(file, 'content_type', '') not in ALLOWED_TYPES:
        raise StorageError('الصورة لازم تكون JPG أو PNG أو WebP')
    if file.size > MAX_BYTES:
        raise StorageError('الصورة أكبر من 10 ميجا')
    upload, _ = _backend()
    return upload(file)


def delete_image(public_id):
    """حذف من المزوّد. لو فشل مابنوقفش حذف السجل."""
    if not public_id:
        return
    try:
        _, delete = _backend()
        delete(public_id)
    except Exception:
        pass
