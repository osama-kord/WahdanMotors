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
        'offer_id', 'offer_title', 'offer_price',
    ];

    protected $casts = [
        'preferred_date' => 'date:Y-m-d',
        'offer_price' => 'decimal:2',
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

    public function offer(): BelongsTo
    {
        return $this->belongsTo(Offer::class);
    }

    /** «عرض الشتا · 999 جنيه»: للتليجرام وأمر الشغل. فاضي لو الحجز مش على عرض. */
    public function offerLine(): string
    {
        if ($this->offer_title === '' || $this->offer_title === null) {
            return '';
        }
        $price = $this->offer_price !== null ? ' · '.rtrim(rtrim(number_format((float) $this->offer_price, 2, '.', ','), '0'), '.').' جنيه' : '';

        return $this->offer_title.$price;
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
