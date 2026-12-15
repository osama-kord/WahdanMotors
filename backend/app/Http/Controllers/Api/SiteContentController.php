<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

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
                $en
            );
            if ($error !== null) {
                $errors[$field] = [$error];
                continue;
            }
            $values[$field] = $cleaned;
        }

        if (array_key_exists('is_published', $data)) {
            $values['is_published'] = filter_var($data['is_published'], FILTER_VALIDATE_BOOLEAN);
        }

        if ($errors) {
            return response()->json($errors, 400);
        }

        $content = SiteContent::getSolo();
        $content->fill($values);
        $content->save();

        return response()->json($content->toApiArray());
    }

    /**
     * قايمة عناصر نصية: كل عنصر dict مفاتيحه معروفة، والعربي مطلوب.
     *
     * @return array{0: array|null, 1: string|null}
     */
    private function cleanList(mixed $value, array $keys, string $required, int $maxItems, string $labelAr, string $labelEn, bool $en): array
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
                $row[$k] = mb_substr(trim((string) ($item[$k] ?? '')), 0, 300);
            }
            if (! array_filter($row)) {
                continue;
            }
            if (($row[$required] ?? '') === '') {
                return [null, $t("{$labelAr}: الصيغة العربي مطلوبة في كل عنصر", "{$labelEn}: the Arabic text is required in every item")];
            }
            $out[] = $row;
        }

        return [$out, null];
    }
}
