<?php

namespace App\Support;

/**
 * قواعد رفع الصور. الواجهة بتحوّل الصورة لـ WebP وبتصغّرها لـ 1600px في المتصفح قبل الرفع،
 * فالسيرفر مبيعملش أي معالجة (لا GD ولا Imagick): بيتأكد إنها صورة ويحفظها زي ما هي.
 * الـ 5 ميجا حد أمان بس للي بيرفع من برة الواجهة؛ الصورة العادية بتوصل 100–300 كيلو.
 */
class ImageUpload
{
    public const MAX_KB = 5120;

    public static function rules(): array
    {
        return ['image', 'mimes:webp,jpg,jpeg,png', 'max:'.self::MAX_KB];
    }
}
