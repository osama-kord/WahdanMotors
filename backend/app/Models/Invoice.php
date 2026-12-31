<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

class Invoice extends Model
{
    public const STATUS_DRAFT = 'draft';

    public const STATUS_SENT = 'sent';

    public const STATUS_PAID = 'paid';

    public const STATUS_VOID = 'void';

    public const STATUSES = [self::STATUS_DRAFT, self::STATUS_SENT, self::STATUS_PAID, self::STATUS_VOID];

    public const STATUS_LABELS = [
        'draft' => 'مسودة',
        'sent' => 'مرسلة',
        'paid' => 'مدفوعة',
        'void' => 'ملغية',
    ];

    protected $fillable = [
        'number', 'public_token', 'work_order_id', 'customer_id', 'vehicle_id',
        'issued_at', 'due_at', 'status', 'tax_rate', 'discount', 'amount_paid',
        'notes', 'source', 'utm_medium', 'utm_campaign', 'quotation_id', 'direct_sale',
    ];

    protected $casts = [
        'direct_sale' => 'boolean',
        'issued_at' => 'date:Y-m-d',
        'due_at' => 'date:Y-m-d',
        'tax_rate' => 'decimal:2',
        'discount' => 'decimal:2',
        'amount_paid' => 'decimal:2',
    ];

    protected static function booted(): void
    {
        static::saving(function (Invoice $invoice) {
            if (! $invoice->number) {
                $last = static::query()->orderByDesc('id')->value('id');
                $invoice->number = 'INV-'.str_pad((string) (($last ?? 0) + 1), 4, '0', STR_PAD_LEFT);
            }
            if (! $invoice->public_token) {
                $invoice->public_token = str_replace('-', '', (string) Str::uuid());
            }
            if (! $invoice->issued_at) {
                $invoice->issued_at = now()->toDateString();
            }
            if ($invoice->work_order_id && ! ($invoice->source || $invoice->utm_campaign)) {
                $wo = $invoice->workOrder;
                if ($wo) {
                    $invoice->source = $wo->source;
                    $invoice->utm_medium = $wo->utm_medium;
                    $invoice->utm_campaign = $wo->utm_campaign;
                }
            }
        });
    }

    /** فواتير البيع المباشر المحسوبة في الفترة (مش مسودة ولا ملغية)، ومعاها بنودها وقطعها */
    public static function salesBetween(string $from, string $to): Collection
    {
        return static::with('lines.part')->where('direct_sale', true)
            ->whereNotIn('status', [self::STATUS_DRAFT, self::STATUS_VOID])
            ->whereDate('issued_at', '>=', $from)->whereDate('issued_at', '<=', $to)->get();
    }

    /** قيمة البيع قبل الضريبة وبعد الخصم، زي WorkOrder::subtotal */
    public function getNetSaleAttribute(): string
    {
        return Money::sub($this->subtotal, $this->discount ?? 0);
    }

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(InvoiceLine::class)->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(InvoicePayment::class)->orderByDesc('paid_at')->orderByDesc('id');
    }

    /** Eager-loaded rows when the list endpoint loaded them, otherwise a fresh query. */
    public function rowsOf(string $relation): Collection
    {
        return $this->relationLoaded($relation) ? $this->getRelation($relation) : $this->{$relation}()->get();
    }

    public function getSubtotalAttribute(): string
    {
        return Money::fmt($this->rowsOf('lines')->sum(fn ($l) => (float) $l->total));
    }

    public function getTaxAmountAttribute(): string
    {
        return Money::fmt((float) $this->subtotal * (float) ($this->tax_rate ?? 0) / 100);
    }

    public function getTotalAttribute(): string
    {
        return Money::sub(Money::add($this->subtotal, $this->tax_amount), $this->discount ?? 0);
    }

    public function getBalanceAttribute(): string
    {
        return Money::sub($this->total, $this->amount_paid ?? 0);
    }

    public function recordedPayments(): string
    {
        return Money::fmt($this->payments()->sum('amount'));
    }

    public function recalcAmountPaid(): string
    {
        $paid = $this->recordedPayments();
        $this->amount_paid = $paid;
        if ($this->status !== self::STATUS_VOID) {
            if ((float) $this->total > 0 && (float) $paid >= (float) $this->total) {
                $this->status = self::STATUS_PAID;
            } elseif ($this->status === self::STATUS_PAID && (float) $paid < (float) $this->total) {
                $this->status = self::STATUS_SENT;
            }
        }
        $this->save();

        return $paid;
    }
}
