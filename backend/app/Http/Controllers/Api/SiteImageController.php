<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use App\Support\ImageUpload;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

/**
 * الصور الثابتة في الموقع (شوف SiteContent::IMAGE_SLOTS): رفع بديل، رجوع للأصلية، أو إخفاء.
 * صور الزيوت والعروض والمعرض ليها الـ API بتاعها.
 */
class SiteImageController extends Controller
{
    public function store(Request $request, string $slot): JsonResponse
    {
        $this->checkSlot($slot);
        $en = UiLang::lang($request) === 'en';
        $v = Validator::make($request->all(), ['image' => ['required', ...ImageUpload::rules()]], [
            'image.required' => $en ? 'Choose a photo' : 'اختار صورة',
            'image.max' => $en ? 'The photo is too large (5 MB at most)' : 'الصورة كبيرة جدًا (5 ميجا بالكتير)',
            'image.image' => $en ? 'This file is not a photo' : 'الملف ده مش صورة',
            'image.mimes' => $en ? 'Use a JPG, PNG or WebP photo' : 'استخدم صورة JPG أو PNG أو WebP',
        ]);
        if ($v->fails()) {
            return response()->json($v->errors()->toArray(), 400);
        }

        return $this->replace($slot, ImageUpload::store($request->file('image'), 'site', $request->file('thumb')));
    }

    /** رجوع للصورة الأصلية */
    public function reset(string $slot): JsonResponse
    {
        $this->checkSlot($slot);

        return $this->replace($slot, null);
    }

    /** إخفاء الصورة من الموقع خالص */
    public function hide(string $slot): JsonResponse
    {
        abort_unless(in_array($slot, SiteContent::HIDEABLE_IMAGES, true), 404);

        return $this->replace($slot, SiteContent::IMAGE_HIDDEN);
    }

    private function checkSlot(string $slot): void
    {
        abort_unless(in_array($slot, SiteContent::IMAGE_SLOTS, true), 404);
    }

    private function replace(string $slot, ?string $value): JsonResponse
    {
        $content = SiteContent::getSolo();
        $images = $content->images ?? [];
        $old = $images[$slot] ?? null;
        unset($images[$slot]);
        if ($value !== null) {
            $images[$slot] = $value;
        }
        $content->images = $images;
        $content->save();
        // المسح بعد الحفظ: لو الحفظ فشل الصورة القديمة تفضل موجودة
        if ($old !== null && $old !== SiteContent::IMAGE_HIDDEN) {
            ImageUpload::delete($old);
        }

        return response()->json(['images' => $content->imageUrls()]);
    }
}
