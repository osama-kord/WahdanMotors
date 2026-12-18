<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Booking extends Model
{
    public const STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'converted'];

    protected $fillable = [
        'service_id', 'customer_id', 'vehicle_id', 'customer_name', 'phone', 'car_type', 'car_model',
        'plate_number', 'notes', 'preferred_date', 'preferred_time', 'status',
        'source', 'utm_medium', 'utm_campaign',
    ];

    protected $casts = [
        'preferred_date' => 'date:Y-m-d',
    ];

    public function service(): BelongsTo
    {
        return $this->belongsTo(Service::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function photos(): HasMany
    {
        return $this->hasMany(BookingPhoto::class)->orderBy('id');
    }

    public function workOrder(): HasOne
    {
        return $this->hasOne(WorkOrder::class);
    }

    /** نفس منطق vehicle_label في سيريالايزر Django. */
    public function getVehicleLabelAttribute(): string
    {
        if ($this->vehicle) {
            return $this->vehicle->label;
        }
        $name = trim(trim((string) $this->car_type).' '.trim((string) $this->car_model));
        if ($this->plate_number) {
            return $name !== '' ? "{$name} - {$this->plate_number}" : $this->plate_number;
        }

        return $name;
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
