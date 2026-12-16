<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Technician extends Model
{
    public const SPECIALTIES = [
        'general' => 'عام',
        'mechanic' => 'ميكانيكا',
        'electric' => 'كهرباء',
        'body' => 'سمكرة ودهان',
        'ac' => 'تكييف',
        'diagnostic' => 'فحص وكمبيوتر',
        'tyres' => 'كاوتش وبطاريات',
    ];

    public const STATUSES = [
        'active' => 'شغال',
        'on_leave' => 'في أجازة',
        'inactive' => 'مش شغال',
    ];

    protected $fillable = ['name', 'phone', 'specialty', 'status', 'notes'];

    protected $attributes = ['phone' => '', 'specialty' => 'general', 'status' => 'active', 'notes' => ''];

    public function tasks(): BelongsToMany
    {
        return $this->belongsToMany(WorkTask::class, 'technician_work_task');
    }

    public function responsibleTasks(): HasMany
    {
        return $this->hasMany(WorkTask::class, 'responsible_id');
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(WorkOrder::class, 'technician_ref_id');
    }
}
