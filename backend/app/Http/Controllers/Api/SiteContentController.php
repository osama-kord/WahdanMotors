<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use App\Support\ImageUpload;
use App\Support\SiteContentDefaults;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

/**
 * محتوى الموقع من لوحة التحكم (للقراءة والتعديل، للمدير بس) — GET/PATCH.
 */
class SiteContentController extends Controller
{
    private const TEXT_MAX = [
        'hero_badge_ar' => 80, 'hero_badge_en' => 80,
        'hero_title_ar' => 120, 'hero_title_en' => 120,
        'hero_highlight_ar' => 80, 'hero_highlight_en' => 80,
        'hero_subtitle_ar' => 300, 'hero_subtitle_en' => 300,
        'spotlight_title_ar' => 120, 'spotlight_title_en' => 120,
        'spotlight_text_ar' => 300, 'spotlight_text_en' => 300,
        'footer_text_ar' => 300, 'footer_text_en' => 300,
        'oils_title_ar' => 120, 'oils_title_en' => 120,
        'oils_text_ar' => 300, 'oils_text_en' => 300,
    ];

    public function show(): JsonResponse
    {
        return response()->json(SiteContent::getSolo()->toApiArray());
    }

    public function update(Request $request): JsonResponse
    {
        $lang = UiLang::lang($request);
        $en = $lang === 'en';
        $data = $request->all();
        $errors = [];
        $values = [];

        foreach (SiteContent::TEXT_FIELDS as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }
            $value = trim((string) ($data[$field] ?? ''));
            if ($field === 'hero_title_ar' && $value === '') {
                $errors[$field] = [$en ? 'The main title is required' : 'العنوان الرئيسي مطلوب'];
                continue;
            }
            if (mb_strlen($value) > self::TEXT_MAX[$field]) {
                $errors[$field] = [$en ? 'This field is too long.' : 'القيمة دي طويلة جدًا.'];
                continue;
            }
            $values[$field] = $value;
        }

        foreach (SiteContent::LIST_FIELDS as $field => $spec) {
            if (! array_key_exists($field, $data)) {
                continue;
            }
            [$cleaned, $error] = $this->cleanList(
                $data[$field],
                $spec['keys'],
                $spec['required'],
                $spec['max'],
                $spec['label_ar'],
                $spec['label_en'],
                $en,
                $spec['len'] ?? 300,
                $spec['also'] ?? [],
            );
            $error ??= $this->checkItems($field, $cleaned ?? [], $spec, $en);
            if ($error !== null) {
                $errors[$field] = [$error];
                continue;
            }
            $values[$field] = $cleaned;
        }

        if (array_key_exists('reviews_url', $data)) {
            $url = trim((string) ($data['reviews_url'] ?? ''));
            if ($url !== '' && ! self::isReviewsUrl($url)) {
                $errors['reviews_url'] = [$en
                    ? 'Paste the link of your Google reviews (Google Maps or g.page)'
                    : 'حط لينك تقييماتكم على جوجل (من خرائط جوجل أو g.page)'];
            } else {
                $values['reviews_url'] = $url;
            }
        }

        if (array_key_exists('is_published', $data)) {
            $values['is_published'] = filter_var($data['is_published'], FILTER_VALIDATE_BOOLEAN);
        }

        if ($errors) {
            return response()->json($errors, 400);
        }

        $content = SiteContent::getSolo();
        $oldOils = $content->oils ?? [];
        $content->fill($values);
        $content->save();
        // صور الزيوت المرفوعة اللي اتشالت من القايمة
        foreach (array_diff(array_column($oldOils, 'image'), array_column($content->oils ?? [], 'image')) as $image) {
            if (self::isOilUpload($image)) {
                Storage::disk('uploads')->delete(substr($image, strlen('/uploads/')));
            }
        }

        return response()->json($content->toApiArray());
    }

    /** صورة قسم «الفحص» في الرئيسية: صورة حقيقية من جوه المركز بدل الصورة الافتراضية */
    public function uploadSpotlightImage(Request $request): JsonResponse
    {
        $en = UiLang::lang($request) === 'en';
        $v = Validator::make($request->all(), ['image' => ['required', ...ImageUpload::rules()]], [
            'image.required' => $en ? 'Choose a photo' : 'اختار صورة',
        ]);
        if ($v->fails()) {
            return response()->json($v->errors()->toArray(), 400);
        }
        $content = SiteContent::getSolo();
        if ($content->spotlight_image) {
            Storage::disk('uploads')->delete($content->spotlight_image);
        }
        $content->spotlight_image = $request->file('image')->store('site', 'uploads');
        $content->save();

        return response()->json($content->toApiArray());
    }

    /** صورة زيت: بترجع اللينك بس، وبتظهر في الموقع لما القايمة تتحفظ */
    public function uploadOilImage(Request $request): JsonResponse
    {
        $en = UiLang::lang($request) === 'en';
        $v = Validator::make($request->all(), ['image' => ['required', ...ImageUpload::rules()]], [
            'image.required' => $en ? 'Choose a photo' : 'اختار صورة',
        ]);
        if ($v->fails()) {
            return response()->json($v->errors()->toArray(), 400);
        }

        return response()->json(['image' => '/uploads/'.$request->file('image')->store('oils', 'uploads')]);
    }

    private static function isOilUpload(string $image): bool
    {
        return (bool) preg_match('#^/uploads/oils/[A-Za-z0-9]+\.(webp|jpe?g|png)$#D', $image);
    }

    public function deleteSpotlightImage(): JsonResponse
    {
        $content = SiteContent::getSolo();
        if ($content->spotlight_image) {
            Storage::disk('uploads')->delete($content->spotlight_image);
            $content->spotlight_image = null;
            $content->save();
        }

        return response()->json($content->toApiArray());
    }

    /** لينك تقييمات جوجل بس: خرائط جوجل أو g.page أو اختصاراتهم */
    private static function isReviewsUrl(string $url): bool
    {
        if (mb_strlen($url) > 500 || ! filter_var($url, FILTER_VALIDATE_URL)) {
            return false;
        }
        $parts = parse_url($url);
        if (! in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) {
            return false;
        }
        $host = strtolower($parts['host'] ?? '');

        return (bool) preg_match('/(^|\.)(google\.(com(\.[a-z]{2})?|co\.[a-z]{2}|[a-z]{2})|goo\.gl|g\.page|g\.co)$/', $host);
    }

    /**
     * شروط إضافية لكل قسم: الرقم رقم، والتقييم من 1 لـ 5.
     */
    private function checkItems(string $field, array $items, array $spec, bool $en): ?string
    {
        $t = fn (string $ar, string $english): string => $en ? "{$spec['label_en']}: {$english}" : "{$spec['label_ar']}: {$ar}";
        foreach ($items as $row) {
            if ($field === 'stats') {
                if (! preg_match('/^\d{1,7}(\.\d)?$/', $row['value'])) {
                    return $t('الرقم لازم يكون رقم بس (زي 15 أو 4.8)', 'the number must be digits only (like 15 or 4.8)');
                }
                if (mb_strlen($row['suffix']) > 4) {
                    return $t('العلامة جنب الرقم 4 حروف بالكتير (زي + أو %)', 'the sign next to the number is 4 characters at most (like + or %)');
                }
            }
            if ($field === 'oils' && ! self::isOilUpload($row['image'])
                && ! in_array($row['image'], array_column(SiteContentDefaults::OILS, 'image'), true)) {
                return $t('الصورة مش صحيحة، ارفعها تاني', 'the photo is not valid, upload it again');
            }
            if ($field === 'testimonials') {
                if ($row['rating'] !== '' && ! in_array($row['rating'], ['1', '2', '3', '4', '5'], true)) {
                    return $t('التقييم من 1 لـ 5 نجوم', 'the rating is 1 to 5 stars');
                }
                if (mb_strlen($row['name']) > 60 || mb_strlen($row['car']) > 60) {
                    return $t('الاسم أو العربية طويل جدًا', 'the name or car is too long');
                }
            }
            if ($field === 'faqs' && (mb_strlen($row['q_ar']) > 200 || mb_strlen($row['q_en']) > 200)) {
                return $t('السؤال طويل جدًا', 'the question is too long');
            }
        }

        return null;
    }

    /**
     * قايمة عناصر نصية: كل عنصر dict مفاتيحه معروفة، والعربي مطلوب.
     *
     * @return array{0: array|null, 1: string|null}
     */
    private function cleanList(mixed $value, array $keys, string $required, int $maxItems, string $labelAr, string $labelEn, bool $en, int $len = 300, array $also = []): array
    {
        $t = fn (string $ar, string $english): string => $en ? $english : $ar;

        if (! is_array($value) || array_is_list($value) === false && $value !== []) {
            // Django بيقبل list بس؛ أي شكل تاني غلط
            if (! is_array($value) || ! array_is_list($value)) {
                return [null, $t("{$labelAr}: القائمة مش بالشكل الصحيح", "{$labelEn}: the list is not in the right format")];
            }
        }
        if (count($value) > $maxItems) {
            return [null, $t("{$labelAr}: الحد الأقصى {$maxItems} عناصر", "{$labelEn}: a maximum of {$maxItems} items")];
        }

        $out = [];
        foreach ($value as $item) {
            if (! is_array($item) || array_is_list($item)) {
                return [null, $t("{$labelAr}: عنصر مش صحيح", "{$labelEn}: invalid item")];
            }
            $row = [];
            foreach ($keys as $k) {
                $row[$k] = mb_substr(trim((string) ($item[$k] ?? '')), 0, $len);
            }
            if (! array_filter($row)) {
                continue;
            }
            if (($row[$required] ?? '') === '') {
                return [null, $required === 'name'
                    ? $t("{$labelAr}: الاسم مطلوب في كل عنصر", "{$labelEn}: the name is required in every item")
                    : $t("{$labelAr}: الصيغة العربي مطلوبة في كل عنصر", "{$labelEn}: the Arabic text is required in every item")];
            }
            foreach ($also as $k) {
                if (($row[$k] ?? '') === '') {
                    return [null, $t("{$labelAr}: كمّل كل الخانات المطلوبة في كل عنصر", "{$labelEn}: fill in every required box in each item")];
                }
            }
            $out[] = $row;
        }

        return [$out, null];
    }
}
