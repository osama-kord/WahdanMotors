<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Supplier extends Model
{
    protected $fillable = ['name', 'phone', 'address', 'notes', 'is_active'];

    protected $attributes = ['phone' => '', 'address' => '', 'notes' => '', 'is_active' => true];

    protected $casts = ['is_active' => 'boolean'];

    public function purchases(): HasMany
    {
        return $this->hasMany(PurchaseInvoice::class);
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SupplierPayment::class);
    }

    /** اللي علينا للمورد: فواتير مستلمة - مرتجعات - مدفوع. */
    public function balance(): string
    {
        return Money::fmt($this->purchases()->where('status', 'received')
            ->with(['lines', 'payments', 'returns'])->get()->sum(fn ($p) => (float) $p->balance));
    }
}
