<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseLine extends Model
{
    protected $fillable = ['purchase_invoice_id', 'part_id', 'quantity', 'unit_cost'];

    protected $casts = ['quantity' => 'integer', 'unit_cost' => 'decimal:2'];

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(PurchaseInvoice::class, 'purchase_invoice_id');
    }

    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SupplierReturn::class);
    }

    public function getTotalAttribute(): string
    {
        return Money::mul($this->quantity, $this->unit_cost);
    }

    public function getReturnedQtyAttribute(): int
    {
        return (int) $this->returns->sum('quantity');
    }
}
