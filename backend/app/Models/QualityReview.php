<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class QualityReview extends Model
{
    public const UPDATED_AT = null;

    public const CREATED_AT = 'reviewed_at';

    public const RESULTS = ['pass' => 'مقبول', 'fail' => 'مرفوض'];

    protected $fillable = ['work_order_id', 'result', 'notes', 'reviewer_id'];

    protected $attributes = ['notes' => ''];

    protected $casts = ['reviewed_at' => 'datetime'];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewer_id');
    }
}
