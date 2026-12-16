<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InspectionItem extends Model
{
    public const CONDITIONS = [
        'unchecked' => 'لسه ما اتفحصش', 'ok' => 'سليم', 'follow_up' => 'يحتاج متابعة', 'repair' => 'يحتاج إصلاح',
    ];

    public const SEVERITIES = ['' => '', 'low' => 'بسيطة', 'medium' => 'متوسطة', 'high' => 'عالية', 'critical' => 'خطر'];

    protected $fillable = [
        'inspection_id', 'inspection_template_item_id', 'system', 'name', 'position', 'condition', 'severity', 'notes',
    ];

    protected $attributes = ['position' => 0, 'condition' => 'unchecked', 'severity' => '', 'notes' => ''];

    protected $casts = ['position' => 'integer'];

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(Inspection::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(InspectionPhoto::class)->orderBy('id');
    }
}
