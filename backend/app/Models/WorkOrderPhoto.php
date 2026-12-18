<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** صورة على أمر شغل (المشكلة عند الاستلام، أثناء الشغل، أو بعد التصليح). بتتخزن في public/uploads. */
class WorkOrderPhoto extends Model
{
    public const STAGES = ['before' => 'عند الاستلام', 'during' => 'أثناء الشغل', 'after' => 'بعد التصليح'];

    protected $fillable = ['work_order_id', 'stage', 'path', 'caption'];

    protected $attributes = ['stage' => 'before', 'caption' => ''];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function getUrlAttribute(): string
    {
        return $this->path ? '/uploads/'.$this->path : '';
    }
}
