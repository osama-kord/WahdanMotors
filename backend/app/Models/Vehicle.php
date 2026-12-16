<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vehicle extends Model
{
    public const TYPES = [
        'passenger' => 'ملاكي',
        'suv' => 'دفع رباعي / SUV',
        'pickup' => 'نقل / ربع نقل',
        'van' => 'ميكروباص / فان',
        'motorcycle' => 'موتوسيكل',
    ];

    protected $fillable = [
        'customer_id', 'make', 'model', 'year', 'plate_number', 'vin', 'color',
        'mileage', 'last_service_mileage', 'next_maintenance_date',
        'service_interval_months', 'service_interval_km', 'vehicle_type', 'notes',
    ];

    protected $attributes = [
        'service_interval_months' => 6,
        'service_interval_km' => 10000,
    ];

    protected $casts = [
        'year' => 'integer',
        'mileage' => 'integer',
        'last_service_mileage' => 'integer',
        'next_maintenance_date' => 'date:Y-m-d',
        'service_interval_months' => 'integer',
        'service_interval_km' => 'integer',
    ];

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function workOrders(): HasMany
    {
        return $this->hasMany(WorkOrder::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function bookings(): HasMany
    {
        return $this->hasMany(Booking::class);
    }

    public function getLabelAttribute(): string
    {
        $parts = [];
        foreach ([$this->make, $this->model] as $part) {
            $part = trim((string) $part);
            if ($part !== '' && ! in_array($part, ['—', '-', '–'], true)) {
                $parts[] = $part;
            }
        }
        $name = implode(' ', $parts);
        if ($this->plate_number) {
            return $name !== '' ? "{$name} - {$this->plate_number}" : $this->plate_number;
        }

        return $name;
    }

    /** سبب استحقاق الصيانة: بالتاريخ و/أو بالكيلومترات، بفاصل العربية نفسها. */
    public function serviceDue(): array
    {
        $today = Carbon::today();
        $reasons = [];
        $dateDue = $this->next_maintenance_date !== null && $this->next_maintenance_date->lte($today);
        if ($dateDue) {
            $reasons[] = 'date';
        } elseif ($this->next_maintenance_date && $this->next_maintenance_date->lte($today->copy()->addDays(30))) {
            $reasons[] = 'soon';
        }

        $kmDue = false;
        $kmLeft = null;
        if ($this->service_interval_km && $this->last_service_mileage !== null && $this->mileage !== null) {
            $kmLeft = ($this->last_service_mileage + $this->service_interval_km) - $this->mileage;
            if ($kmLeft <= 0) {
                $kmDue = true;
                $reasons[] = 'km';
            }
        }

        return [
            'reasons' => $reasons,
            'date_due' => $dateDue,
            'km_due' => $kmDue,
            'km_left' => $kmLeft,
            'interval_months' => $this->service_interval_months,
            'interval_km' => $this->service_interval_km,
        ];
    }

    /** أمر الشغل المفتوح على العربية دي، لو فيه. */
    /** Work orders still in the shop (not delivered/cancelled), newest first. */
    public function openWorkOrders(): HasMany
    {
        return $this->hasMany(WorkOrder::class)
            ->whereNotIn('status', [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED])
            ->orderByDesc('opened_at')->orderByDesc('id');
    }

    public function openWorkOrder(): ?array
    {
        $orders = $this->relationLoaded('openWorkOrders') ? $this->openWorkOrders : $this->openWorkOrders()->get();
        if ($orders->isEmpty()) {
            return null;
        }
        $latest = $orders->first();

        return [
            'number' => $latest->number,
            'status' => $latest->status,
            'status_label' => WorkOrder::STATUS_LABELS[$latest->status] ?? $latest->status,
        ];
    }
}
