<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** قائمة فحص قابلة للتعديل لكل نوع عربية. vehicle_type فاضي = تنفع لأي نوع. */
class InspectionTemplate extends Model
{
    protected $fillable = ['name', 'vehicle_type', 'is_active'];

    protected $attributes = ['vehicle_type' => '', 'is_active' => true];

    protected $casts = ['is_active' => 'boolean'];

    public function items(): HasMany
    {
        return $this->hasMany(InspectionTemplateItem::class)->orderBy('position')->orderBy('id');
    }
}
