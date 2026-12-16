<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** صورة لعطل (item) أو صورة عامة للفحص. بتتخزن جوه public/uploads زي صور المعرض. */
class InspectionPhoto extends Model
{
    protected $fillable = ['inspection_id', 'inspection_item_id', 'path', 'caption'];

    protected $attributes = ['caption' => ''];

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(Inspection::class);
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(InspectionItem::class, 'inspection_item_id');
    }

    public function getUrlAttribute(): string
    {
        return $this->path ? '/uploads/'.$this->path : '';
    }
}
