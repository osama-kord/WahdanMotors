<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** مصروف يومي. لو اتربط بأمر شغل بيدخل في تكلفته. */
class Expense extends Model
{
    protected $fillable = [
        'date', 'expense_category_id', 'amount', 'method', 'description', 'work_order_id', 'created_by_id',
    ];

    protected $attributes = ['method' => 'cash', 'description' => ''];

    protected $casts = ['date' => 'date:Y-m-d', 'amount' => 'decimal:2'];

    public function category(): BelongsTo
    {
        return $this->belongsTo(ExpenseCategory::class, 'expense_category_id');
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }
}
