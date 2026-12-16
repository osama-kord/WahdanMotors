<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** بند في مقايسة: أجرة أو قطعة غيار. العميل بيوافق أو يرفض كل بند لوحده. */
class QuotationLine extends Model
{
    public const KINDS = ['labor' => 'أجرة', 'part' => 'قطعة غيار'];

    public const DECISIONS = ['pending' => 'في الانتظار', 'approved' => 'موافق', 'rejected' => 'مرفوض'];

    public const CHANNELS = [
        'link' => 'من لينك المقايسة',
        'in_person' => 'شخصيًا في المركز',
        'phone' => 'تليفون',
        'whatsapp' => 'واتساب',
    ];

    protected $fillable = [
        'quotation_id', 'kind', 'part_id', 'description', 'details', 'quantity', 'unit_price',
        'decision', 'decided_at', 'decided_via', 'decided_by', 'decision_note',
    ];

    protected $attributes = [
        'kind' => 'labor', 'details' => '', 'quantity' => 1, 'unit_price' => 0, 'decision' => 'pending',
        'decided_via' => '', 'decided_by' => '', 'decision_note' => '',
    ];

    protected $casts = [
        'quantity' => 'decimal:2',
        'unit_price' => 'decimal:2',
        'decided_at' => 'datetime',
    ];

    public function quotation(): BelongsTo
    {
        return $this->belongsTo(Quotation::class);
    }

    public function part(): BelongsTo
    {
        return $this->belongsTo(Part::class);
    }

    public function workOrderItem(): HasOne
    {
        return $this->hasOne(WorkOrderItem::class);
    }

    public function partUsage(): HasOne
    {
        return $this->hasOne(PartUsage::class);
    }

    public function getTotalAttribute(): string
    {
        return Money::mul($this->quantity, $this->unit_price);
    }

    public function getConsumedAttribute(): bool
    {
        return $this->workOrderItem !== null || $this->partUsage !== null;
    }
}
