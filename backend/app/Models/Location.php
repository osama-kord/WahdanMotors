<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Location extends Model
{
    protected $fillable = [
        'name_ar', 'name_en', 'address_ar', 'address_en', 'phone', 'mobile', 'whatsapp',
        'latitude', 'longitude', 'google_maps_url', 'facebook_url', 'is_active', 'sort_order',
    ];

    protected $casts = [
        'latitude' => 'decimal:6',
        'longitude' => 'decimal:6',
        'is_active' => 'boolean',
        'sort_order' => 'integer',
    ];

    public function getEmbedUrlAttribute(): string
    {
        if ($this->latitude !== null && $this->longitude !== null) {
            return 'https://maps.google.com/maps?q='.$this->latitude.','.$this->longitude.'&z=15&output=embed';
        }

        $query = $this->address_en ?: $this->address_ar ?: $this->name_en ?: $this->name_ar;
        if ($query) {
            return 'https://maps.google.com/maps?q='.urlencode($query).'&output=embed';
        }

        return '';
    }
}
