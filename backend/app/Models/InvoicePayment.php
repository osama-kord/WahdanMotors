<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class InvoicePayment extends Model
{
    public const UPDATED_AT = null;

    public const METHODS = ['cash', 'card', 'transfer', 'wallet', 'other'];

    protected $fillable = [
        'invoice_id', 'amount', 'method', 'paid_at', 'note', 'reversal_of_id',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'paid_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (InvoicePayment $payment) {
            if ($payment->paid_at === null) {
                $payment->paid_at = now();
            }
        });
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function reversalOf(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reversal_of_id');
    }

    public function reversedBy(): HasOne
    {
        return $this->hasOne(self::class, 'reversal_of_id');
    }

    public function getReversedAttribute(): bool
    {
        return $this->reversedBy()->exists();
    }
}
