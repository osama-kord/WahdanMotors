<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Offer extends Model
{
    protected $fillable = [
        'title_ar', 'title_en', 'description_ar', 'description_en', 'image',
        'price', 'old_price', 'service_id', 'starts_on', 'ends_on', 'is_active', 'sort_order',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'old_price' => 'decimal:2',
        'starts_on' => 'date:Y-m-d',
        'ends_on' => 'date:Y-m-d',
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    /** النهارده بتوقيت الورشة (مصر)، عشان العرض ميختفيش أو يظهر قبل معاده بساعتين. */
    public static function today(): string
    {
        return now(config('app.timezone') ?: 'Africa/Cairo')->toDateString();
    }

    /** العروض اللي ظاهرة للعملاء دلوقتي: مفعّلة وجوه مدتها. */
    public function scopeLive(Builder $q): Builder
    {
        $today = self::today();

        return $q->where('is_active', true)
            ->where(fn ($w) => $w->whereNull('starts_on')->orWhereDate('starts_on', '<=', $today))
            ->where(fn ($w) => $w->whereNull('ends_on')->orWhereDate('ends_on', '>=', $today));
    }

    /** live / scheduled / expired / hidden: للوحة التحكم. */
    public function status(): string
    {
        if (! $this->is_active) {
            return 'hidden';
        }
        $today = self::today();
        if ($this->starts_on && $this->starts_on->toDateString() > $today) {
            return 'scheduled';
        }
        if ($this->ends_on && $this->ends_on->toDateString() < $today) {
            return 'expired';
        }

        return 'live';
    }
}
