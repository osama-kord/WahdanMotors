<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierPayment extends Model
{
    protected $fillable = ['supplier_id', 'purchase_invoice_id', 'amount', 'method', 'paid_at', 'note', 'created_by_id'];

    protected $attributes = ['method' => 'cash', 'note' => ''];

    protected $casts = ['amount' => 'decimal:2', 'paid_at' => 'date:Y-m-d'];

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(PurchaseInvoice::class, 'purchase_invoice_id');
    }
}
