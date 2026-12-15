<?php

namespace App\Models;

use App\Support\Dates;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class WorkOrder extends Model
{
    public const STATUS_DRAFT = 'draft';

    public const STATUS_OPEN = 'open';

    public const STATUS_IN_PROGRESS = 'in_progress';

    public const STATUS_WAITING_PARTS = 'waiting_parts';

    public const STATUS_DONE = 'done';

    public const STATUS_DELIVERED = 'delivered';

    public const STATUS_CANCELLED = 'cancelled';

    public const STATUSES = [
        self::STATUS_DRAFT, self::STATUS_OPEN, self::STATUS_IN_PROGRESS,
        self::STATUS_WAITING_PARTS, self::STATUS_DONE, self::STATUS_DELIVERED,
        self::STATUS_CANCELLED,
    ];

    public const STATUS_LABELS = [
        'draft' => 'مسودة',
        'open' => 'مفتوح',
        'in_progress' => 'جاري العمل',
        'waiting_parts' => 'بانتظار قطع غيار',
        'done' => 'تم العمل',
        'delivered' => 'تم التسليم',
        'cancelled' => 'ملغي',
    ];

    public const CLOSED_STATUSES = [self::STATUS_DONE, self::STATUS_DELIVERED];

    public const TRANSITIONS = [
        'draft' => ['open', 'cancelled'],
        'open' => ['in_progress', 'cancelled'],
        'in_progress' => ['waiting_parts', 'done', 'cancelled'],
        'waiting_parts' => ['in_progress', 'cancelled'],
        'done' => ['delivered', 'in_progress'],
        'delivered' => [],
        'cancelled' => [],
    ];

    public const INITIAL_STATUSES = [self::STATUS_DRAFT, self::STATUS_OPEN];

    protected $fillable = [
        'number', 'customer_id', 'vehicle_id', 'booking_id', 'status', 'technician',
        'origin_work_order_id', 'mileage_in', 'complaint', 'diagnosis', 'notes',
        'discount', 'tax_rate', 'opened_at', 'closed_at', 'source', 'utm_medium', 'utm_campaign',
    ];

    protected $casts = [
        'discount' => 'decimal:2',
        'tax_rate' => 'decimal:2',
        'mileage_in' => 'integer',
        'opened_at' => 'datetime',
        'closed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (WorkOrder $order) {
            if (! $order->number) {
                $last = static::query()->orderByDesc('id')->value('id');
                $order->number = 'WO-'.str_pad((string) (($last ?? 0) + 1), 4, '0', STR_PAD_LEFT);
            }
            if (in_array($order->status, self::CLOSED_STATUSES, true) && ! $order->closed_at) {
                $order->closed_at = now();
            }
            $order->copyAttributionFromBooking();
        });

        static::saved(function (WorkOrder $order) {
            $previous = $order->getOriginal('status');
            $closingNow = in_array($order->status, self::CLOSED_STATUSES, true)
                && ! in_array($previous, self::CLOSED_STATUSES, true);
            if ($closingNow) {
                $order->applyServiceClose();
            }
            if ($order->status === self::STATUS_DELIVERED && $previous !== self::STATUS_DELIVERED) {
                $order->createWarranties();
            }
            if ($order->status === self::STATUS_CANCELLED && $previous !== self::STATUS_CANCELLED) {
                $order->returnParts();
            }
        });
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(Booking::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(WorkOrderItem::class)->orderBy('id');
    }

    public function partUsages(): HasMany
    {
        return $this->hasMany(PartUsage::class)->orderBy('id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function originWorkOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'origin_work_order_id');
    }

    public function followups(): HasMany
    {
        return $this->hasMany(self::class, 'origin_work_order_id');
    }

    public function copyAttributionFromBooking(): void
    {
        if ($this->source || $this->utm_campaign || ! $this->booking_id) {
            return;
        }
        $booking = $this->booking;
        if ($booking) {
            $this->source = $booking->source ?: '';
            $this->utm_medium = $booking->utm_medium ?: '';
            $this->utm_campaign = $booking->utm_campaign ?: '';
        }
    }

    public function createWarranties(): void
    {
        // الضمان هيتنقل في مرحلة «الباقي» — لحد دلوقتي مفيش تنفيذ هنا.
    }

    public function applyServiceClose(): void
    {
        $vehicle = $this->vehicle;
        if ($vehicle === null) {
            return;
        }
        $closedOn = $this->closed_at ? Carbon::parse($this->closed_at)->toDate() : Carbon::today();
        $vehicle->next_maintenance_date = Dates::addMonths($closedOn, (int) $vehicle->service_interval_months);
        if ($this->mileage_in) {
            $vehicle->last_service_mileage = $this->mileage_in;
            if (! $vehicle->mileage || $this->mileage_in > $vehicle->mileage) {
                $vehicle->mileage = $this->mileage_in;
            }
        }
        $vehicle->save();
    }

    /** إلغاء أمر شغل: القطع المصروفة بترجع للمخزن بحركة إضافة واضحة. */
    public function returnParts(): void
    {
        $usages = $this->partUsages()
            ->whereNull('returned_at')->where('customer_supplied', false)
            ->with('part')->get();
        foreach ($usages as $usage) {
            $part = $usage->part;
            $part->stock_qty = $part->stock_qty + $usage->quantity;
            $part->save();
            StockMovement::create([
                'part_id' => $part->id,
                'kind' => 'in',
                'quantity' => $usage->quantity,
                'reason' => "إرجاع قطع غيار — إلغاء أمر شغل {$this->number}",
                'work_order_id' => $this->id,
            ]);
            $usage->returned_at = now();
            $usage->save();
        }
    }

    public function getAllowedNextAttribute(): array
    {
        return self::TRANSITIONS[$this->status] ?? [];
    }

    public function getLaborTotalAttribute(): string
    {
        return Money::fmt($this->items()->get()->sum(fn ($i) => (float) $i->total));
    }

    public function getPartsTotalAttribute(): string
    {
        return Money::fmt($this->partUsages()->whereNull('returned_at')->get()
            ->sum(fn ($p) => (float) $p->total));
    }

    public function getSubtotalAttribute(): string
    {
        return Money::sub(Money::add($this->labor_total, $this->parts_total), $this->discount ?? 0);
    }

    public function getTaxAmountAttribute(): string
    {
        return Money::fmt((float) $this->subtotal * (float) ($this->tax_rate ?? 0) / 100);
    }

    public function getTotalAttribute(): string
    {
        return Money::add($this->subtotal, $this->tax_amount);
    }
}
