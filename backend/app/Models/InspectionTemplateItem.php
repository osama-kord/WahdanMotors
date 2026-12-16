<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InspectionTemplateItem extends Model
{
    protected $fillable = ['inspection_template_id', 'system', 'name', 'position', 'is_active'];

    protected $attributes = ['position' => 0, 'is_active' => true];

    protected $casts = ['is_active' => 'boolean', 'position' => 'integer'];

    public function template(): BelongsTo
    {
        return $this->belongsTo(InspectionTemplate::class, 'inspection_template_id');
    }
}
