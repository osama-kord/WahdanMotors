<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Inspection extends Model
{
    public const SYSTEMS = [
        'engine' => 'المحرك', 'gearbox' => 'الفتيس', 'suspension' => 'العفشة', 'brakes' => 'الفرامل',
        'electrical' => 'الكهرباء', 'ac' => 'التكييف', 'tyres' => 'الكاوتش', 'body' => 'الهيكل والزجاج',
        'other' => 'أخرى',
    ];

    public const STAGES = ['intake' => 'استلام العربية', 'diagnosis' => 'فحص وتشخيص', 'handover' => 'تسليم العربية'];

    public const STATUSES = ['draft' => 'جاري الفحص', 'completed' => 'مكتمل'];

    public const FUEL = [
        '' => '', 'empty' => 'فاضي', 'quarter' => 'ربع', 'half' => 'نص', 'three_quarters' => 'ثلاث أرباع', 'full' => 'فل',
    ];

    protected $fillable = [
        'number', 'public_token', 'work_order_id', 'vehicle_id', 'customer_id', 'inspection_template_id',
        'stage', 'status', 'mileage', 'fuel_level', 'warning_lights', 'exterior_notes', 'belongings',
        'summary', 'inspector', 'shared_at', 'completed_at', 'created_by',
    ];

    protected $attributes = [
        'stage' => 'diagnosis', 'status' => 'draft', 'fuel_level' => '', 'warning_lights' => '',
        'exterior_notes' => '', 'belongings' => '', 'summary' => '', 'inspector' => '', 'created_by' => '',
    ];

    protected $casts = [
        'mileage' => 'integer',
        'shared_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::saving(function (Inspection $ins) {
            if (! $ins->public_token) {
                $ins->public_token = bin2hex(random_bytes(16));
            }
            if (! $ins->number) {
                $last = static::query()->orderByDesc('id')->value('id');
                $ins->number = 'INS-'.str_pad((string) (($last ?? 0) + 1), 4, '0', STR_PAD_LEFT);
            }
        });
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(Vehicle::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function template(): BelongsTo
    {
        return $this->belongsTo(InspectionTemplate::class, 'inspection_template_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(InspectionItem::class)->orderBy('position')->orderBy('id');
    }

    public function photos(): HasMany
    {
        return $this->hasMany(InspectionPhoto::class)->orderBy('id');
    }

    public function faultCounts(): array
    {
        $items = $this->items;

        return [
            'ok' => $items->where('condition', 'ok')->count(),
            'follow_up' => $items->where('condition', 'follow_up')->count(),
            'repair' => $items->where('condition', 'repair')->count(),
            'unchecked' => $items->where('condition', 'unchecked')->count(),
        ];
    }
}
