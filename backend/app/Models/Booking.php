<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Booking extends Model
{
    public const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled'];

    protected $fillable = [
        'service_id', 'customer_name', 'phone', 'car_type', 'car_model',
        'plate_number', 'notes', 'preferred_date', 'preferred_time', 'status',
    ];

    protected $casts = [
        'preferred_date' => 'date:Y-m-d',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function getPreferredTimeFormattedAttribute(): string
    {
        $time = (string) $this->preferred_time;
        if (preg_match('/^\d{2}:\d{2}$/', $time)) {
            return $time.':00';
        }

        return $time;
    }
}
