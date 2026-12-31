<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvoiceLine extends Model
{
    protected $fillable = [
        'invoice_id', 'description', 'quantity', 'unit_price', 'part_id', 'unit_cost',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'unit_cost' => 'decimal:2',
    ];

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    /** القطعة اللي اتباعت من المخزن (بيع مباشر بس) */
    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    public function getCostTotalAttribute(): string
    {
        return $this->part_id ? Money::mul($this->quantity, $this->unit_cost ?? 0) : '0.00';
    }

    public function getTotalAttribute(): string
    {
        return Money::mul($this->quantity, $this->unit_price);
    }
}
