<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** ضمان على بند أجرة أو قطعة. بيبدأ يوم التسليم وبينتهي بعد المدة. */
class Warranty extends Model
{
    protected $fillable = [
        'work_order_id', 'work_order_item_id', 'part_usage_id', 'description', 'days', 'start_date', 'end_date', 'notes',
    ];

    protected $attributes = ['notes' => ''];

    protected $casts = ['days' => 'integer', 'start_date' => 'date:Y-m-d', 'end_date' => 'date:Y-m-d'];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function claims(): HasMany
    {
        return $this->hasMany(WarrantyClaim::class);
    }

    public function activeOn(?Carbon $day = null): bool
    {
        $day = ($day ?? Carbon::today())->toDateString();

        return $this->start_date->toDateString() <= $day && $day <= $this->end_date->toDateString();
    }
}
