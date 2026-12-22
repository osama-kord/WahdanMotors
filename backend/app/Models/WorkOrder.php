<?php

namespace App\Models;

use App\Support\Dates;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Collection;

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
        'origin_work_order_id', 'technician_ref_id', 'mileage_in', 'complaint', 'diagnosis', 'notes',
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
        // useCurrent() في SQLite بيكتب وقت UTC والتطبيق بيقراه بتوقيت مصر، فالأمر اللي يتفتح
        // بين 12 و2 بالليل كان بيتسجّل بتاريخ امبارح. الوقت بييجي من التطبيق بدل القاعدة.
        static::creating(function (WorkOrder $order) {
            $order->opened_at ??= now();
        });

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

    public function photos(): HasMany
    {
        return $this->hasMany(WorkOrderPhoto::class)->orderBy('id');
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

    public function technicianRef(): BelongsTo
    {
        return $this->belongsTo(Technician::class, 'technician_ref_id');
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class);
    }

    public function inspections(): HasMany
    {
        return $this->hasMany(Inspection::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    public function tasks(): HasMany
    {
        return $this->hasMany(WorkTask::class);
    }

    public function qualityReviews(): HasMany
    {
        return $this->hasMany(QualityReview::class)->orderByDesc('reviewed_at')->orderByDesc('id');
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class)->orderByDesc('date')->orderByDesc('id');
    }

    public function warranties(): HasMany
    {
        return $this->hasMany(Warranty::class)->orderBy('end_date')->orderBy('id');
    }

    public function warrantyClaims(): HasMany
    {
        return $this->hasMany(WarrantyClaim::class)->orderByDesc('created_at')->orderByDesc('id');
    }

    /** المقايسة الحالية (آخر نسخة مش قديمة)، أو null. */
    public function activeQuotation(): ?Quotation
    {
        if ($this->relationLoaded('quotations')) {
            return $this->quotations->where('status', '!=', 'superseded')
                ->sortByDesc(fn ($q) => [$q->version, $q->id])->first();
        }

        return $this->quotations()->where('status', '!=', 'superseded')
            ->orderByDesc('version')->orderByDesc('id')->first();
    }

    /** Relations the list endpoint eager-loads so serializing many orders stays a fixed number of queries. */
    public const LIST_RELATIONS = [
        'customer', 'vehicle', 'items', 'partUsages.part', 'quotations.lines', 'inspections.items',
        'technicianRef', 'tasks', 'qualityReviews', 'warrantyClaims', 'originWorkOrder',
    ];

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

    /** التسليم = بداية الضمان: سجل ضمان لكل بند أجرة أو قطعة ليها مدة (القطع اللي من العميل مالهاش ضمان). */
    public function createWarranties(): void
    {
        if (! \App\Support\AddonsCatalog::enabled('warranty')) {
            return;
        }
        $start = Carbon::today();
        foreach ($this->items()->where('warranty_days', '>', 0)->get() as $item) {
            Warranty::firstOrCreate(
                ['work_order_id' => $this->id, 'work_order_item_id' => $item->id],
                ['description' => $item->description, 'days' => $item->warranty_days,
                    'start_date' => $start->toDateString(),
                    'end_date' => $start->copy()->addDays($item->warranty_days)->toDateString()]);
        }
        $usages = $this->partUsages()->with('part')->where('warranty_days', '>', 0)
            ->where('customer_supplied', false)->whereNull('returned_at')->get();
        foreach ($usages as $usage) {
            Warranty::firstOrCreate(
                ['work_order_id' => $this->id, 'part_usage_id' => $usage->id],
                ['description' => $usage->part->name_ar, 'days' => $usage->warranty_days,
                    'start_date' => $start->toDateString(),
                    'end_date' => $start->copy()->addDays($usage->warranty_days)->toDateString()]);
        }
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

    /**
     * The relation's rows: the eager-loaded collection when the list endpoint loaded it,
     * otherwise a fresh query (so single-order endpoints always see the latest rows).
     */
    public function rowsOf(string $relation): Collection
    {
        return $this->relationLoaded($relation) ? $this->getRelation($relation) : $this->{$relation}()->get();
    }

    public function getLaborTotalAttribute(): string
    {
        return Money::fmt($this->rowsOf('items')->sum(fn ($i) => (float) $i->total));
    }

    public function getPartsTotalAttribute(): string
    {
        return Money::fmt($this->rowsOf('partUsages')->whereNull('returned_at')
            ->sum(fn ($p) => (float) $p->total));
    }

    public function getSubtotalAttribute(): string
    {
        return Money::sub(Money::add($this->labor_total, $this->parts_total), $this->discount ?? 0);
    }

    public function getTaxAmountAttribute(): string
    {
        return self::taxOf($this->subtotal, $this->tax_rate);
    }

    public function getTotalAttribute(): string
    {
        $subtotal = $this->subtotal;

        return Money::add($subtotal, self::taxOf($subtotal, $this->tax_rate));
    }

    private static function taxOf(string $subtotal, $rate): string
    {
        return Money::fmt((float) $subtotal * (float) ($rate ?? 0) / 100);
    }
}
