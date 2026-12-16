<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** مرتجع للمورد: بينقص المخزن وبينقص اللي علينا للمورد. */
class SupplierReturn extends Model
{
    protected $fillable = [
        'purchase_invoice_id', 'purchase_line_id', 'quantity', 'unit_cost', 'reason', 'returned_at', 'created_by_id',
    ];

    protected $attributes = ['reason' => ''];

    protected $casts = ['quantity' => 'integer', 'unit_cost' => 'decimal:2', 'returned_at' => 'date:Y-m-d'];

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(PurchaseInvoice::class, 'purchase_invoice_id');
    }

    public function line(): BelongsTo
    {
        return $this->belongsTo(PurchaseLine::class, 'purchase_line_id');
    }

    public function getTotalAttribute(): string
    {
        return Money::mul($this->quantity, $this->unit_cost);
    }
}
