<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * سجل المراجعة — نفس audit/logger.py: التسجيل لو فشل لأي سبب العملية الأصلية ما تتأثرش.
 */
class AuditLogger
{
    public function log(
        ?Request $request,
        string $action,
        mixed $obj = null,
        string $label = '',
        ?array $before = null,
        ?array $after = null,
        ?string $objectType = null,
        mixed $objectId = null
    ): void {
        try {
            $user = $request?->user();
            if ($user !== null && ! $user instanceof User) {
                $user = null;
            }
            if ($obj instanceof User && $user === null) {
                $user = $obj;
            }

            $defaultType = 'user';
            if ($obj !== null && ! $obj instanceof User) {
                $defaultType = strtolower(class_basename($obj));
            }

            AuditLog::create([
                'user_id' => $user?->id,
                'username' => $user?->username ?? '',
                'action' => $action,
                'object_type' => $objectType ?: $defaultType,
                'object_id' => $objectId !== null ? $objectId : ($obj?->getKey() ?? $user?->getKey()),
                'object_label' => mb_substr((string) $label, 0, 200),
                'before' => $before,
                'after' => $after,
            ]);
        } catch (\Throwable $e) {
            Log::error('audit log write failed: '.$e->getMessage());
        }
    }
}
