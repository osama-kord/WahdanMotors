<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

/**
 * رفع الصور. الواجهة بتحوّل الصورة لـ WebP وبتصغّرها لـ 1600px في المتصفح قبل الرفع،
 * وبتبعت معاها نسخة مصغّرة (480px) للقوايم. السيرفر مبيعملش أي معالجة (لا GD ولا Imagick):
 * بيتأكد إنها صورة ويحفظها زي ما هي، فمفيش أي حمل على الاستضافة.
 *
 * المصغّرة بتتحفظ جنب الأصل بنفس الاسم + "_t" (gallery/abc.webp ← gallery/abc_t.webp)،
 * فمش محتاجة عمود في الداتابيز.
 */
class ImageUpload
{
    public const MAX_KB = 5120;

    /** المصغّرة اللي جاية من الواجهة غالبًا 15–35 كيلو. */
    public const THUMB_MAX_KB = 400;

    public static function rules(int $maxKb = self::MAX_KB): array
    {
        return ['image', 'mimes:webp,jpg,jpeg,png', 'max:'.$maxKb];
    }

    /** بيحفظ الصورة (ومصغّرتها لو اتبعتت وسليمة) ويرجّع المسار جوه disk uploads. */
    public static function store(UploadedFile $file, string $dir, ?UploadedFile $thumb = null): string
    {
        $path = $file->store($dir, 'uploads');
        if ($thumb !== null && self::validThumb($thumb, $path)) {
            $thumb->storeAs(dirname($path), self::thumbName($path), 'uploads');
        }

        return $path;
    }

    private static function validThumb(UploadedFile $thumb, string $path): bool
    {
        if (Validator::make(['t' => $thumb], ['t' => self::rules(self::THUMB_MAX_KB)])->fails()) {
            return false;
        }

        // نفس نوع الأصل، عشان الاسم يبقى معروف من غير ما نخزنه
        return strtolower((string) $thumb->guessExtension()) === strtolower(pathinfo($path, PATHINFO_EXTENSION));
    }

    private static function thumbName(string $path): string
    {
        return pathinfo($path, PATHINFO_FILENAME).'_t.'.pathinfo($path, PATHINFO_EXTENSION);
    }

    public static function thumbPath(string $path): string
    {
        $dir = dirname($path);

        return ($dir === '.' ? '' : $dir.'/').self::thumbName($path);
    }

    public static function url(?string $path): ?string
    {
        return $path ? '/uploads/'.$path : null;
    }

    /** رابط المصغّرة لو موجودة، وإلا رابط الصورة نفسها (الصور القديمة اللي اترفعت قبل المصغّرات). */
    public static function thumbUrl(?string $path): ?string
    {
        if (! $path) {
            return null;
        }
        $thumb = self::thumbPath($path);

        return Storage::disk('uploads')->exists($thumb) ? '/uploads/'.$thumb : '/uploads/'.$path;
    }

    public static function delete(?string $path): void
    {
        if ($path) {
            Storage::disk('uploads')->delete([$path, self::thumbPath($path)]);
        }
    }
}
