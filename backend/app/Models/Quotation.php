<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

/** مقايسة (عرض سعر) للعميل قبل بدء الشغل. كل تعديل بعد الإرسال بيطلع نسخة جديدة. */
class Quotation extends Model
{
    public const STATUSES = [
        'draft' => 'مسودة',
        'sent' => 'مرسلة للعميل',
        'approved' => 'معتمدة',
        'partial' => 'معتمدة جزئيًا',
        'rejected' => 'مرفوضة',
        'superseded' => 'نسخة قديمة',
    ];

    protected $fillable = [
        'number', 'version', 'public_token', 'customer_id', 'vehicle_id', 'work_order_id',
        'status', 'notes', 'sent_at', 'decided_at', 'created_by',
    ];

    protected $attributes = ['status' => 'draft', 'notes' => '', 'version' => 1, 'created_by' => ''];

    protected $casts = [
        'version' => 'integer',
        'sent_at' => 'datetime',
        'decided_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (Quotation $q) {
            if (! $q->number) {
                $last = static::query()->orderByDesc('id')->value('id');
                $q->number = 'QT-'.str_pad((string) (($last ?? 0) + 1), 4, '0', STR_PAD_LEFT);
            }
            if (! $q->public_token) {
                $q->public_token = str_replace('-', '', (string) Str::uuid());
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

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function lines(): HasMany
    {
        return $this->hasMany(QuotationLine::class)->orderBy('id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function getLabelAttribute(): string
    {
        return "{$this->number} v{$this->version}";
    }

    private function sumLines(callable $filter): string
    {
        return Money::fmt($this->lines->filter($filter)->sum(fn ($l) => (float) $l->total));
    }

    public function getLaborTotalAttribute(): string
    {
        return $this->sumLines(fn ($l) => $l->kind === 'labor');
    }

    public function getPartsTotalAttribute(): string
    {
        return $this->sumLines(fn ($l) => $l->kind === 'part');
    }

    public function getTotalAttribute(): string
    {
        return Money::add($this->labor_total, $this->parts_total);
    }

    public function getApprovedTotalAttribute(): string
    {
        return $this->sumLines(fn ($l) => $l->decision === 'approved');
    }

    public function getPendingCountAttribute(): int
    {
        return $this->lines->where('decision', 'pending')->count();
    }

    /** بعد كل قرار: لو مفيش بند معلّق الحالة بتتحدد من القرارات. */
    public function refreshStatus(): void
    {
        if (in_array($this->status, ['draft', 'superseded'], true)) {
            return;
        }
        $lines = $this->lines()->get();
        if ($lines->isEmpty() || $lines->contains('decision', 'pending')) {
            $this->status = 'sent';
        } else {
            $approved = $lines->where('decision', 'approved')->count();
            $this->status = $approved === $lines->count() ? 'approved' : ($approved === 0 ? 'rejected' : 'partial');
        }
        $this->save();
        $this->unsetRelation('lines');
    }
}
