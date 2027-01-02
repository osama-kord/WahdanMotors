<?php

namespace App\Models;

use App\Support\ImageUpload;
use App\Support\SiteContentDefaults;
use Illuminate\Database\Eloquent\Model;

class SiteContent extends Model
{
    public const TEXT_FIELDS = [
        'hero_badge_ar', 'hero_badge_en', 'hero_title_ar', 'hero_title_en',
        'hero_highlight_ar', 'hero_highlight_en', 'hero_subtitle_ar', 'hero_subtitle_en',
        'spotlight_title_ar', 'spotlight_title_en', 'spotlight_text_ar', 'spotlight_text_en',
        'footer_text_ar', 'footer_text_en',
        'oils_title_ar', 'oils_title_en', 'oils_text_ar', 'oils_text_en',
        'cars_title_ar', 'cars_title_en', 'cars_text_ar', 'cars_text_en',
    ];

    public const LIST_FIELDS = [
        'trust_items' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'نقاط الثقة', 'label_en' => 'trust points'],
        'strip_items' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 4, 'label_ar' => 'الشريط', 'label_en' => 'the bar'],
        'why_cards' => ['keys' => ['title_ar', 'title_en', 'desc_ar', 'desc_en'], 'required' => 'title_ar', 'max' => 6, 'label_ar' => 'كروت المميزات', 'label_en' => 'feature cards'],
        'steps' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'الخطوات', 'label_en' => 'steps'],
        'spotlight_bullets' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'نقاط الفحص', 'label_en' => 'inspection points'],
        // أقسام الرئيسية الإضافية: فاضية لحد ما صاحب المركز يملاها ببيانات حقيقية
        'stats' => ['keys' => ['value', 'suffix', 'label_ar', 'label_en'], 'required' => 'label_ar', 'also' => ['value'], 'max' => 4, 'len' => 60,
            'label_ar' => 'الأرقام', 'label_en' => 'numbers'],
        'testimonials' => ['keys' => ['name', 'car', 'rating', 'text_ar', 'text_en'], 'required' => 'text_ar', 'also' => ['name'], 'max' => 12, 'len' => 500,
            'label_ar' => 'آراء العملاء', 'label_en' => 'reviews'],
        'brands' => ['keys' => ['name'], 'required' => 'name', 'max' => 24, 'len' => 40,
            'label_ar' => 'الماركات', 'label_en' => 'brands'],
        'faqs' => ['keys' => ['q_ar', 'q_en', 'a_ar', 'a_en'], 'required' => 'q_ar', 'also' => ['a_ar'], 'max' => 10, 'len' => 800,
            'label_ar' => 'الأسئلة الشائعة', 'label_en' => 'FAQ'],
        'oils' => ['keys' => ['image', 'name', 'specs', 'type_ar', 'type_en'], 'required' => 'name', 'also' => ['image', 'type_ar'], 'max' => 12, 'len' => 120,
            'label_ar' => 'الزيوت', 'label_en' => 'oils'],
        'cars' => ['keys' => ['name_ar', 'name_en', 'makes_ar', 'makes_en', 'work_ar', 'work_en'], 'required' => 'name_ar', 'also' => ['work_ar'], 'max' => 8, 'len' => 400,
            'label_ar' => 'أنواع العربيات', 'label_en' => 'car types'],
    ];

    /** الصور الثابتة اللي بتتغير من «صور الموقع». المفتاح هو نفسه في الواجهة (utils/siteImages.js). */
    public const IMAGE_SLOTS = ['logo', 'logo_dark', 'hero', 'spotlight', 'share', 'icon'];

    /** اللي ينفع تتشال من الموقع خالص، من غير صورة مكانها */
    public const HIDEABLE_IMAGES = ['hero', 'spotlight'];

    public const IMAGE_HIDDEN = 'hidden';

    /** قوايم كل عنصر فيها بيتحفظ كـ JSON */
    public const JSON_LISTS = ['trust_items', 'strip_items', 'why_cards', 'steps', 'spotlight_bullets', 'stats', 'testimonials', 'brands', 'faqs', 'oils', 'cars'];

    protected $fillable = [
        'phone', 'whatsapp',
        ...self::TEXT_FIELDS,
        ...self::JSON_LISTS,
        'reviews_url', 'images',
        'hours', 'is_published',
    ];

    protected $casts = [
        'trust_items' => 'array',
        'strip_items' => 'array',
        'why_cards' => 'array',
        'steps' => 'array',
        'spotlight_bullets' => 'array',
        'stats' => 'array',
        'testimonials' => 'array',
        'brands' => 'array',
        'faqs' => 'array',
        'oils' => 'array',
        'cars' => 'array',
        'images' => 'array',
        'hours' => 'array',
        'is_published' => 'boolean',
    ];

    public static function getSolo(): self
    {
        $obj = static::query()->first();
        if ($obj) {
            return $obj;
        }

        $settings = WorkshopSettings::getSolo();
        $days = array_map('intval', $settings->dayList());

        $hours = [];
        for ($d = 0; $d < 7; $d++) {
            $hours[] = [
                'day' => $d,
                'closed' => ! in_array($d, $days, true),
                'open' => substr((string) $settings->open_time, 0, 5),
                'close' => substr((string) $settings->close_time, 0, 5),
            ];
        }

        return static::create(array_merge(SiteContentDefaults::attributes(), ['hours' => $hours]));
    }

    /** لكل صورة: لينك الصورة المرفوعة، أو 'hidden'، أو null (الصورة الأصلية). */
    public function imageUrls(): array
    {
        $out = [];
        foreach (self::IMAGE_SLOTS as $slot) {
            $value = $this->images[$slot] ?? null;
            $out[$slot] = $value === self::IMAGE_HIDDEN ? $value : ImageUpload::url($value);
        }

        return $out;
    }

    /** شكل الـ API: نفس حقول السيريالايزر في نسخة Django. */
    public function toApiArray(bool $includeMeta = true): array
    {
        $data = [];
        foreach (self::TEXT_FIELDS as $field) {
            $data[$field] = $this->{$field};
        }
        foreach (self::JSON_LISTS as $field) {
            $data[$field] = $this->{$field} ?? [];
        }
        $data['reviews_url'] = $this->reviews_url ?: '';
        $data['images'] = $this->imageUrls();
        if ($includeMeta) {
            $data['is_published'] = (bool) $this->is_published;
            $data['updated_at'] = $this->updated_at?->toIso8601String();
        }

        return $data;
    }
}
