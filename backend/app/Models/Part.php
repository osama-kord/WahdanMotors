<?php

namespace App\Models;

use App\Support\Money;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Part extends Model
{
    protected $fillable = [
        'code', 'name_ar', 'name_en', 'unit', 'cost_price', 'sale_price',
        'stock_qty', 'reorder_level', 'warranty_days', 'location', 'is_active',
    ];

    protected $casts = [
        'cost_price' => 'decimal:2',
        'sale_price' => 'decimal:2',
        'stock_qty' => 'integer',
        'reorder_level' => 'integer',
        'warranty_days' => 'integer',
        'is_active' => 'boolean',
    ];

    public function movements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function usages(): HasMany
    {
        return $this->hasMany(PartUsage::class);
    }

    public function getLowStockAttribute(): bool
    {
        return $this->stock_qty <= $this->reorder_level;
    }

    public function getStockValueAttribute(): string
    {
        return Money::mul($this->stock_qty, $this->cost_price ?? 0);
    }
}
