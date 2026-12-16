<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * عرض سجل المراجعة (للقراءة فقط، للمدير)، مع فلتر بالمستخدم والتاريخ والنوع.
 */
class AuditLogController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $query = AuditLog::query();

        if ($request->query('user')) {
            $query->where('username', $request->query('user'));
        }
        if (in_array($request->query('action'), array_keys(AuditLog::ACTIONS), true)) {
            $query->where('action', $request->query('action'));
        }
        $start = $this->day($request->query('from'));
        $end = $this->day($request->query('to'), end: true);
        if ($start) {
            $query->where('created_at', '>=', $start);
        }
        if ($end) {
            $query->where('created_at', '<=', $end);
        }

        try {
            $limit = max(1, min((int) ($request->query('limit') ?: 100), 500));
        } catch (\Throwable) {
            $limit = 100;
        }

        $users = AuditLog::where('username', '!=', '')
            ->distinct()->orderBy('username')->pluck('username')
            ->unique()->sort()->values();

        $total = $query->count();
        $results = $query->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get()
            ->map(fn (AuditLog $r) => [
                'id' => $r->id,
                'created_at' => $r->created_at?->toIso8601String(),
                'username' => $r->username,
                'action' => $r->action,
                'action_label' => AuditLog::ACTIONS[$r->action] ?? $r->action,
                'object_type' => $r->object_type,
                'object_id' => $r->object_id,
                'object_label' => $r->object_label,
                'before' => $r->before,
                'after' => $r->after,
            ]);

        return response()->json([
            'users' => $users,
            'actions' => collect(AuditLog::ACTIONS)->map(fn ($label, $value) => [
                'value' => $value,
                'label' => $label,
            ])->values(),
            'count' => $total,
            'results' => $results,
        ]);
    }

    private function day(mixed $value, bool $end = false): ?Carbon
    {
        if (! $value || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', (string) $value)) {
            return null;
        }
        try {
            $d = Carbon::parse((string) $value);
        } catch (\Throwable) {
            return null;
        }

        return $end ? $d->endOfDay() : $d->startOfDay();
    }
}
