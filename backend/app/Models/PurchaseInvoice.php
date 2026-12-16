<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseInvoice extends Model
{
    public const STATUSES = ['draft' => 'مسودة', 'received' => 'اتستلمت', 'cancelled' => 'ملغية'];

    protected $fillable = [
        'number', 'supplier_id', 'supplier_ref', 'date', 'status', 'notes', 'received_at', 'created_by_id',
    ];

    protected $attributes = ['supplier_ref' => '', 'status' => 'draft', 'notes' => ''];

    protected $casts = ['date' => 'date:Y-m-d', 'received_at' => 'datetime'];

    protected static function booted(): void
    {
        static::saving(function (PurchaseInvoice $p) {
            if (! $p->number) {
                $last = static::query()->orderByDesc('id')->value('id');
                $p->number = 'PUR-'.str_pad((string) (($last ?? 0) + 1), 4, '0', STR_PAD_LEFT);
            }
            if (! $p->date) {
                $p->date = now()->toDateString();
            }
        });
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(PurchaseLine::class)->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(SupplierPayment::class)->orderByDesc('paid_at')->orderByDesc('id');
    }

    public function returns(): HasMany
    {
        return $this->hasMany(SupplierReturn::class)->orderByDesc('returned_at')->orderByDesc('id');
    }

    public function getTotalAttribute(): string
    {
        return Money::fmt($this->lines->sum(fn ($l) => (float) $l->total));
    }

    public function getPaidAttribute(): string
    {
        return Money::fmt($this->payments->sum(fn ($p) => (float) $p->amount));
    }

    public function getReturnedTotalAttribute(): string
    {
        return Money::fmt($this->returns->sum(fn ($r) => (float) $r->total));
    }

    public function getBalanceAttribute(): string
    {
        if ($this->status !== 'received') {
            return '0.00';
        }

        return Money::fmt((float) $this->total - (float) $this->returned_total - (float) $this->paid);
    }
}
