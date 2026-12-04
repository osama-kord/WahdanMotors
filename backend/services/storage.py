"""تخزين صور المعرض: نقطة واحدة نبدّل منها المزوّد (Cloudinary أو R2).

الصور مابتتخزنش على السيرفر. اللي بيتحفظ في قاعدة البيانات هو المعرّف
والروابط والأبعاد بس. لحد ما يتحدد المزوّد ويتظبط حسابه، الرفع بيرجع
StorageNotConfigured والواجهة بتعرض رسالة واضحة.

المزوّد الحالي: Cloudinary. المفاتيح من متغيرات البيئة (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)
مش من الكود. لتوصيل مزوّد تاني (R2 مثلًا): اضبط GALLERY_STORAGE في الإعدادات واكتب دالتين في BACKENDS:
    upload(file) -> {'public_id', 'url', 'thumb_url', 'width', 'height'}
    delete(public_id) -> None
"""
import hashlib
import time

import requests
from django.conf import settings

ALLOWED_TYPES = {'image/jpeg', 'image/png', 'image/webp'}
MAX_BYTES = 10 * 1024 * 1024


class StorageNotConfigured(Exception):
    pass


class StorageError(Exception):
    pass




FOLDER = 'wahdan-motors/gallery'
# اللي بيتخزن عند Cloudinary: أقصى 2400px. اللي بيتسلّم للزائر: أصغر من كده، بصيغة WebP/AVIF تلقائيًا.
STORE_TRANSFORM = 'c_limit,w_2400,h_2400'
FULL = {'w': 1600}
THUMB = {'w': 640, 'h': 360}


def _cfg():
    c = settings
    if not (c.CLOUDINARY_CLOUD_NAME and c.CLOUDINARY_API_KEY and c.CLOUDINARY_API_SECRET):
        raise StorageNotConfigured('cloudinary')
    return c.CLOUDINARY_CLOUD_NAME, c.CLOUDINARY_API_KEY, c.CLOUDINARY_API_SECRET


def _sign(params, secret):
    to_sign = '&'.join(f'{k}={params[k]}' for k in sorted(params) if params[k] not in ('', None))
    return hashlib.sha1((to_sign + secret).encode()).hexdigest()


def delivery_url(cloud, public_id, transform):
    return f'https://res.cloudinary.com/{cloud}/image/upload/{transform}/{public_id}'


def _cloudinary_upload(file, folder=None):
    cloud, key, secret = _cfg()
    params = {'folder': folder or FOLDER, 'timestamp': int(time.time()), 'transformation': STORE_TRANSFORM}
    data = {**params, 'api_key': key, 'signature': _sign(params, secret)}
    try:
        res = requests.post(f'https://api.cloudinary.com/v1_1/{cloud}/image/upload', data=data,
                            files={'file': (file.name, file.read(), file.content_type)}, timeout=40)
        body = res.json()
    except (requests.RequestException, ValueError):
        raise StorageError('تعذر رفع الصورة دلوقتي. جرّب تاني بعد شوية.')
    if res.status_code != 200 or 'public_id' not in body:
        raise StorageError('خدمة الصور رفضت الرفع. جرّب صورة تانية.')
    w, h = int(body['width']), int(body['height'])
    full_w = min(w, FULL['w'])
    full_h = round(h * full_w / w)
    pid = body['public_id']
    return {
        'public_id': pid,
        'url': delivery_url(cloud, pid, f"c_limit,w_{FULL['w']},q_auto,f_auto"),
        'thumb_url': delivery_url(cloud, pid, f"c_fill,w_{THUMB['w']},h_{THUMB['h']},q_auto,f_auto"),
        'width': full_w,
        'height': full_h,
    }


def _cloudinary_delete(public_id):
    cloud, key, secret = _cfg()
    params = {'public_id': public_id, 'timestamp': int(time.time())}
    requests.post(f'https://api.cloudinary.com/v1_1/{cloud}/image/destroy',
                  data={**params, 'api_key': key, 'signature': _sign(params, secret)}, timeout=20)


BACKENDS = {'cloudinary': (_cloudinary_upload, _cloudinary_delete)}


def _backend():
    name = getattr(settings, 'GALLERY_STORAGE', '') or ''
    if name not in BACKENDS:
        raise StorageNotConfigured(name)
    return BACKENDS[name]


def upload_image(file, folder=None):
    """يرفع الصورة للمزوّد ويرجّع بياناتها. بيتحقق من النوع والحجم الأول."""
    if getattr(file, 'content_type', '') not in ALLOWED_TYPES:
        raise StorageError('الصورة لازم تكون JPG أو PNG أو WebP')
    if file.size > MAX_BYTES:
        raise StorageError('الصورة أكبر من 10 ميجا')
    upload, _ = _backend()
    return upload(file, folder) if folder else upload(file)


def delete_image(public_id):
    """حذف من المزوّد. لو فشل مابنوقفش حذف السجل."""
    if not public_id:
        return
    try:
        _, delete = _backend()
        delete(public_id)
    except Exception:
        pass
