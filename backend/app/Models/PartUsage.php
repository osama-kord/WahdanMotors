<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PartUsage extends Model
{
    protected $fillable = [
        'work_order_id', 'part_id', 'quantity', 'unit_price', 'returned_at',
        'warranty_days', 'customer_supplied', 'unit_cost', 'quotation_line_id',
    ];

    protected $casts = [
        'quantity' => 'integer',
        'unit_price' => 'decimal:2',
        'unit_cost' => 'decimal:2',
        'returned_at' => 'datetime',
        'warranty_days' => 'integer',
        'customer_supplied' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::creating(function (PartUsage $usage) {
            $part = $usage->part;
            if ($part === null) {
                return;
            }
            if (! $usage->unit_price && ! $usage->customer_supplied) {
                $usage->unit_price = $part->sale_price;
            }
            if (! $usage->warranty_days && ! $usage->customer_supplied) {
                $usage->warranty_days = $part->warranty_days;
            }
            if ($usage->unit_cost === null) {
                $usage->unit_cost = $usage->customer_supplied ? 0 : $part->cost_price;
            }
        });

        static::created(function (PartUsage $usage) {
            if ($usage->customer_supplied) {
                return;
            }
            $part = $usage->part;
            $part->stock_qty = $part->stock_qty - $usage->quantity;
            $part->save();
            StockMovement::create([
                'part_id' => $part->id,
                'kind' => 'out',
                'quantity' => $usage->quantity,
                'reason' => "صرف على أمر شغل {$usage->workOrder->number}",
                'work_order_id' => $usage->work_order_id,
            ]);
        });
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    public function quotationLine(): BelongsTo
    {
        return $this->belongsTo(QuotationLine::class);
    }

    public function getTotalAttribute(): string
    {
        return Money::mul($this->quantity, $this->unit_price);
    }

    public function getCostTotalAttribute(): string
    {
        if ($this->customer_supplied) {
            return '0.00';
        }
        $cost = $this->unit_cost !== null ? $this->unit_cost : ($this->part->cost_price ?? 0);

        return Money::mul($this->quantity, $cost);
    }
}
