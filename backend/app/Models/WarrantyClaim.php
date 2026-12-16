<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class WarrantyClaim extends Model
{
    public const DECISIONS = ['pending' => 'لسه متقرّرش', 'accepted' => 'مقبول', 'rejected' => 'مرفوض'];

    protected $fillable = [
        'work_order_id', 'warranty_id', 'complaint', 'within_warranty', 'decision', 'reason',
        'decided_by_id', 'decided_at', 'created_by_id',
    ];

    protected $attributes = ['complaint' => '', 'decision' => 'pending', 'reason' => ''];

    protected $casts = ['within_warranty' => 'boolean', 'decided_at' => 'datetime'];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function warranty(): BelongsTo
    {
        return $this->belongsTo(Warranty::class);
    }

    public function decidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by_id');
    }
}
