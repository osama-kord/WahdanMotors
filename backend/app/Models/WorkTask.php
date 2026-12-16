<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class WorkTask extends Model
{
    public const STATUSES = [
        'pending' => 'في الانتظار',
        'in_progress' => 'شغالة',
        'done' => 'خلصت',
        'cancelled' => 'اتلغت',
    ];

    public const OPEN = ['pending', 'in_progress'];

    protected $fillable = [
        'work_order_id', 'title', 'notes', 'responsible_id', 'status',
        'due_at', 'started_at', 'finished_at', 'created_by_id',
    ];

    protected $attributes = ['notes' => '', 'status' => 'pending'];

    protected $casts = [
        'due_at' => 'datetime',
        'started_at' => 'datetime',
        'finished_at' => 'datetime',
    ];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function assignees(): BelongsToMany
    {
        return $this->belongsToMany(Technician::class, 'technician_work_task')->orderBy('technicians.id');
    }

    public function responsible(): BelongsTo
    {
        return $this->belongsTo(Technician::class, 'responsible_id');
    }

    public function getIsOverdueAttribute(): bool
    {
        return in_array($this->status, self::OPEN, true) && $this->due_at !== null && $this->due_at->isPast();
    }
}
