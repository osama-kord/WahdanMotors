<?php

namespace App\Models;

use App\Support\SiteContentDefaults;
use Illuminate\Database\Eloquent\Model;

class SiteContent extends Model
{
    public const TEXT_FIELDS = [
        'hero_badge_ar', 'hero_badge_en', 'hero_title_ar', 'hero_title_en',
        'hero_highlight_ar', 'hero_highlight_en', 'hero_subtitle_ar', 'hero_subtitle_en',
        'spotlight_title_ar', 'spotlight_title_en', 'spotlight_text_ar', 'spotlight_text_en',
        'footer_text_ar', 'footer_text_en',
    ];

    public const LIST_FIELDS = [
        'trust_items' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'نقاط الثقة', 'label_en' => 'trust points'],
        'strip_items' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 4, 'label_ar' => 'الشريط', 'label_en' => 'the bar'],
        'why_cards' => ['keys' => ['title_ar', 'title_en', 'desc_ar', 'desc_en'], 'required' => 'title_ar', 'max' => 6, 'label_ar' => 'كروت المميزات', 'label_en' => 'feature cards'],
        'steps' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'الخطوات', 'label_en' => 'steps'],
        'spotlight_bullets' => ['keys' => ['ar', 'en'], 'required' => 'ar', 'max' => 6, 'label_ar' => 'نقاط الفحص', 'label_en' => 'inspection points'],
    ];

    protected $fillable = [
        'phone', 'whatsapp',
        ...self::TEXT_FIELDS,
        'trust_items', 'strip_items', 'why_cards', 'steps', 'spotlight_bullets',
        'hours', 'is_published',
    ];

    protected $casts = [
        'trust_items' => 'array',
        'strip_items' => 'array',
        'why_cards' => 'array',
        'steps' => 'array',
        'spotlight_bullets' => 'array',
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

    /** شكل الـ API: نفس حقول السيريالايزر في نسخة Django. */
    public function toApiArray(bool $includeMeta = true): array
    {
        $data = [];
        foreach (self::TEXT_FIELDS as $field) {
            $data[$field] = $this->{$field};
        }
        foreach (['trust_items', 'strip_items', 'why_cards', 'steps', 'spotlight_bullets'] as $field) {
            $data[$field] = $this->{$field} ?? [];
        }
        if ($includeMeta) {
            $data['is_published'] = (bool) $this->is_published;
            $data['updated_at'] = $this->updated_at?->toIso8601String();
        }

        return $data;
    }
}
