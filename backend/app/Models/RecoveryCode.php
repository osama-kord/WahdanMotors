<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RecoveryCode extends Model
{
    protected $fillable = [
        'user_id', 'code_hash', 'used_at', 'failed_attempts', 'locked_until',
    ];

    protected $casts = [
        'used_at' => 'datetime',
        'locked_until' => 'datetime',
        'failed_attempts' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isLocked($now = null): bool
    {
        $now = $now ?: now();

        return $this->locked_until !== null && $this->locked_until->isFuture();
    }
}
