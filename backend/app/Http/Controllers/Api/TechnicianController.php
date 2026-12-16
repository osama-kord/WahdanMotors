<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QualityReview;
use App\Models\Technician;
use App\Models\WorkOrder;
use App\Models\WorkTask;
use App\Services\AuditLogger;
use App\Support\UiLang;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * الفنيون والمهام ومراجعة الجودة: سجل فنيين، إسناد مهمة لفني أو أكتر مع فني مسؤول،
 * وقت بداية ونهاية، متابعة المتأخر، إنتاجية الفني، ومراجعة جودة قبل التسليم.
 */
class TechnicianController extends Controller
{
    private const CLOSED_WO = ['delivered', 'cancelled'];

    private const TASK_FLOW = [
        'pending' => ['in_progress', 'cancelled'],
        'in_progress' => ['done', 'cancelled'],
        'done' => ['in_progress'],
        'cancelled' => [],
    ];

    public function __construct(private AuditLogger $audit)
    {
    }

    private function detail(string $msg, int $status = 400): JsonResponse
    {
        return response()->json(['detail' => $msg], $status);
    }

    private function isAdmin(Request $request): bool
    {
        return $request->user()?->role === 'admin';
    }

    private function adminOnly(): JsonResponse
    {
        return $this->detail('هذه العملية للمدير فقط', 403);
    }

    // ---------------------------------------------------------------- serializers

    private static function technician(Technician $t): array
    {
        $open = $t->tasks()->whereIn('work_tasks.status', WorkTask::OPEN);

        return [
            'id' => $t->id, 'name' => $t->name, 'phone' => $t->phone,
            'specialty' => $t->specialty, 'specialty_label' => Technician::SPECIALTIES[$t->specialty] ?? $t->specialty,
            'status' => $t->status, 'status_label' => Technician::STATUSES[$t->status] ?? $t->status,
            'notes' => $t->notes,
            'open_tasks' => (clone $open)->count(),
            'overdue_tasks' => (clone $open)->where('due_at', '<', now())->count(),
            'created_at' => $t->created_at?->toIso8601String(),
        ];
    }

    public static function task(WorkTask $t): array
    {
        $t->loadMissing(['workOrder.vehicle', 'responsible', 'assignees']);

        return [
            'id' => $t->id, 'work_order' => $t->work_order_id, 'work_order_number' => $t->workOrder?->number,
            'vehicle_label' => $t->workOrder?->vehicle?->label ?? '', 'vehicle_plate' => $t->workOrder?->vehicle?->plate_number ?? '',
            'title' => $t->title, 'notes' => $t->notes,
            'assignees' => $t->assignees->pluck('id')->values(),
            'assignee_list' => $t->assignees->map(fn ($a) => ['id' => $a->id, 'name' => $a->name])->values(),
            'responsible' => $t->responsible_id, 'responsible_name' => $t->responsible?->name ?? '',
            'status' => $t->status, 'status_label' => WorkTask::STATUSES[$t->status] ?? $t->status,
            'due_at' => $t->due_at?->toIso8601String(), 'started_at' => $t->started_at?->toIso8601String(),
            'finished_at' => $t->finished_at?->toIso8601String(), 'is_overdue' => $t->is_overdue,
            'duration_minutes' => ($t->started_at && $t->finished_at)
                ? intdiv($t->finished_at->getTimestamp() - $t->started_at->getTimestamp(), 60) : null,
            'created_at' => $t->created_at?->toIso8601String(),
        ];
    }

    private static function review(QualityReview $r): array
    {
        return [
            'id' => $r->id, 'work_order' => $r->work_order_id, 'result' => $r->result,
            'result_label' => QualityReview::RESULTS[$r->result] ?? $r->result, 'notes' => $r->notes,
            'reviewer_name' => $r->reviewer?->username ?? '', 'reviewed_at' => $r->reviewed_at?->toIso8601String(),
        ];
    }

    // ---------------------------------------------------------------- technicians

    public function index(Request $request): JsonResponse
    {
        $qs = Technician::orderBy('name');
        $st = $request->query('status');
        if (array_key_exists((string) $st, Technician::STATUSES)) {
            $qs->where('status', $st);
        }

        return response()->json($qs->get()->map(fn ($t) => self::technician($t))->values());
    }

    private function technicianErrors(Request $request, ?Technician $inst): array
    {
        $partial = $inst !== null;
        $v = Validator::make($request->all(), [
            'name' => [$partial ? 'sometimes' : 'required', 'nullable', 'string', 'max:80'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:30'],
            'specialty' => ['sometimes', 'in:'.implode(',', array_keys(Technician::SPECIALTIES))],
            'status' => ['sometimes', 'in:'.implode(',', array_keys(Technician::STATUSES))],
            'notes' => ['sometimes', 'nullable', 'string'],
        ]);
        $errors = $v->errors()->toArray();
        if (! isset($errors['name']) && ($request->has('name') || ! $partial)) {
            $name = trim((string) ($request->input('name') ?? ''));
            if ($name === '') {
                $errors['name'] = [UiLang::tr($request, 'اسم الفني مطلوب', 'The technician name is required')];
            } else {
                $dup = Technician::whereRaw('LOWER(name) = ?', [mb_strtolower($name)]);
                if ($inst) {
                    $dup->where('id', '!=', $inst->id);
                }
                if ($dup->exists()) {
                    $errors['name'] = [UiLang::tr($request, 'فيه فني بنفس الاسم ده', 'A technician with that name already exists')];
                }
            }
        }

        return $errors;
    }

    private function technicianFields(Request $request): array
    {
        $out = [];
        foreach (['name', 'phone', 'specialty', 'status', 'notes'] as $f) {
            if ($request->has($f)) {
                $out[$f] = trim((string) ($request->input($f) ?? ''));
            }
        }

        return $out;
    }

    public function store(Request $request): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($errors = $this->technicianErrors($request, null)) {
            return response()->json($errors, 400);
        }
        $t = Technician::create($this->technicianFields($request));
        $this->audit->log($request, 'technician_save', $t, $t->name, null, ['status' => $t->status, 'specialty' => $t->specialty]);

        return response()->json(self::technician($t->fresh()), 201);
    }

    public function show(Technician $technician): JsonResponse
    {
        return response()->json(self::technician($technician));
    }

    public function update(Request $request, Technician $technician): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($errors = $this->technicianErrors($request, $technician)) {
            return response()->json($errors, 400);
        }
        $before = ['status' => $technician->status, 'specialty' => $technician->specialty];
        $technician->fill($this->technicianFields($request))->save();
        $this->audit->log($request, 'technician_save', $technician, $technician->name, $before,
            ['status' => $technician->status, 'specialty' => $technician->specialty]);

        return response()->json(self::technician($technician));
    }

    public function destroy(Request $request, Technician $technician): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($technician->tasks()->exists() || $technician->workOrders()->exists() || $technician->responsibleTasks()->exists()) {
            return $this->detail(UiLang::tr($request,
                'الفني ده عليه مهام أو أوامر شغل، فمينفعش يتمسح. غيّر حالته لـ«مش شغال» بدل كده.',
                'This technician has tasks or work orders, so they cannot be deleted. Set them to “not working” instead.'));
        }
        $label = $technician->name;
        $id = $technician->id;
        $technician->delete();
        $this->audit->log($request, 'delete', null, $label, ['label' => $label], objectType: 'technician', objectId: $id);

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- tasks

    public function tasksIndex(Request $request): JsonResponse
    {
        $qs = WorkTask::with(['workOrder.vehicle', 'responsible', 'assignees']);
        if ($w = $request->query('work_order')) {
            $qs->where('work_order_id', $w);
        }
        if ($t = $request->query('technician')) {
            $qs->whereHas('assignees', fn ($a) => $a->where('technicians.id', $t));
        }
        if (array_key_exists((string) $request->query('status'), WorkTask::STATUSES)) {
            $qs->where('status', $request->query('status'));
        }
        if ($request->query('overdue') === '1') {
            $qs->whereIn('status', WorkTask::OPEN)->where('due_at', '<', now());
        }
        if ($request->query('open') === '1') {
            $qs->whereIn('status', WorkTask::OPEN);
        }
        // المهام اللي من غير موعد في الآخر، زي ترتيب Postgres في نسخة Django
        $qs->orderByRaw('due_at IS NULL')->orderBy('due_at')->orderBy('id');

        return response()->json($qs->get()->map(fn ($t) => self::task($t))->values());
    }

    /**
     * نفس TaskSerializer.validate: الفني اللي بيتضاف لازم يكون شغال، والمسؤول لازم يبقى من المسندين،
     * ولو محدش اتحدد مسؤول يبقى أول واحد في المسندين. بيرجّع [errors, attrs, assigneeIds|null].
     */
    private function validateTask(Request $request, ?WorkTask $inst): array
    {
        $v = Validator::make($request->all(), [
            'title' => [$inst ? 'sometimes' : 'required', 'nullable', 'string', 'max:150'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'assignees' => ['sometimes', 'array'],
            'assignees.*' => ['integer', 'exists:technicians,id'],
            'responsible' => ['sometimes', 'nullable', 'integer', 'exists:technicians,id'],
            'due_at' => ['sometimes', 'nullable', 'date'],
        ]);
        $errors = $v->errors()->toArray();
        if (! isset($errors['title']) && ($request->has('title') || ! $inst)) {
            if (trim((string) ($request->input('title') ?? '')) === '') {
                $errors['title'] = [UiLang::tr($request, 'اسم المهمة مطلوب', 'The task name is required')];
            }
        }
        if ($errors) {
            return [$errors, null, null];
        }

        $current = $inst ? $inst->assignees->all() : [];
        $currentIds = array_map(fn ($t) => $t->id, $current);
        $final = $request->has('assignees')
            ? Technician::whereIn('id', $request->input('assignees', []))->get()->all()
            : $current;
        $respGiven = $request->has('responsible');
        $resp = $respGiven
            ? ($request->input('responsible') ? Technician::find($request->input('responsible')) : null)
            : $inst?->responsible;

        foreach ($final as $t) {
            if (! in_array($t->id, $currentIds, true) && $t->status !== 'active') {
                return [['assignees' => [UiLang::tr($request, "الفني {$t->name} مش شغال دلوقتي", "Technician {$t->name} is not active")]], null, null];
            }
        }
        $attrs = [];
        $assignees = $request->has('assignees') ? array_map(fn ($t) => $t->id, $final) : null;
        if ($resp !== null) {
            $finalIds = array_map(fn ($t) => $t->id, $final);
            if (! in_array($resp->id, $finalIds, true)) {
                if ($resp->status !== 'active' && (! $inst || $resp->id !== $inst->responsible_id)) {
                    return [['responsible' => [UiLang::tr($request, "الفني {$resp->name} مش شغال دلوقتي", "Technician {$resp->name} is not active")]], null, null];
                }
                $assignees = array_merge($finalIds, [$resp->id]);
            }
            if ($respGiven) {
                $attrs['responsible_id'] = $resp->id;
            }
        } elseif ($respGiven) {
            $attrs['responsible_id'] = null;
        } elseif ($final && ! ($inst && $inst->responsible_id)) {
            $attrs['responsible_id'] = $final[0]->id;
        }
        if ($request->has('title')) {
            $attrs['title'] = trim((string) $request->input('title'));
        }
        if ($request->has('notes')) {
            $attrs['notes'] = (string) ($request->input('notes') ?? '');
        }
        if ($request->has('due_at')) {
            $attrs['due_at'] = $request->input('due_at') ? Carbon::parse($request->input('due_at')) : null;
        }

        return [null, $attrs, $assignees];
    }

    public function taskStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if (in_array($workOrder->status, self::CLOSED_WO, true)) {
            return $this->detail(UiLang::tr($request,
                'أمر الشغل ده اتقفل (اتسلّم أو اتلغى)، مينفعش تتضاف عليه مهام.',
                'This work order is closed (delivered or cancelled), so tasks cannot be added to it.'));
        }
        [$errors, $attrs, $assignees] = $this->validateTask($request, null);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $task = DB::transaction(function () use ($request, $workOrder, $attrs, $assignees) {
            $task = WorkTask::create($attrs + ['work_order_id' => $workOrder->id, 'created_by_id' => $request->user()?->id]);
            $task->assignees()->sync($assignees ?? []);

            return $task;
        });
        $task->load(['assignees', 'responsible']);
        $this->audit->log($request, 'task_create', $task, "{$workOrder->number}: {$task->title}", null,
            ['assignees' => $task->assignees->pluck('name')->all(), 'responsible' => $task->responsible?->name ?? '']);

        return response()->json(self::task($task), 201);
    }

    public function taskShow(WorkTask $task): JsonResponse
    {
        return response()->json(self::task($task));
    }

    public function taskUpdate(Request $request, WorkTask $task): JsonResponse
    {
        if (in_array($task->status, ['done', 'cancelled'], true)) {
            return $this->detail(UiLang::tr($request, 'المهمة دي خلصت أو اتلغت، مينفعش تتعدل.',
                'This task is done or cancelled, so it cannot be edited.'));
        }
        $task->load(['assignees', 'responsible', 'workOrder']);
        [$errors, $attrs, $assignees] = $this->validateTask($request, $task);
        if ($errors) {
            return response()->json($errors, 400);
        }
        $before = ['assignees' => $task->assignees->pluck('name')->all(), 'responsible' => $task->responsible?->name ?? ''];
        DB::transaction(function () use ($task, $attrs, $assignees) {
            $task->fill($attrs)->save();
            if ($assignees !== null) {
                $task->assignees()->sync($assignees);
            }
        });
        $task->load(['assignees', 'responsible']);
        $after = ['assignees' => $task->assignees->pluck('name')->all(), 'responsible' => $task->responsible?->name ?? ''];
        if ($before !== $after) {
            $this->audit->log($request, 'task_assign', $task, "{$task->workOrder->number}: {$task->title}", $before, $after);
        }

        return response()->json(self::task($task));
    }

    public function taskDestroy(Request $request, WorkTask $task): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        $label = "{$task->workOrder->number}: {$task->title}";
        $id = $task->id;
        $task->delete();
        $this->audit->log($request, 'delete', null, $label, ['label' => $label], objectType: 'worktask', objectId: $id);

        return response()->json(null, 204);
    }

    /** بداية ونهاية الشغل: pending ← in_progress ← done، أو إلغاء. إعادة فتح مهمة خلصت للمدير بس. */
    public function taskStatus(Request $request, WorkTask $task): JsonResponse
    {
        $new = (string) $request->input('status');
        if (! array_key_exists($new, WorkTask::STATUSES)) {
            return $this->detail(UiLang::tr($request, 'الحالة مش صحيحة', 'Invalid status'));
        }
        if (! in_array($new, self::TASK_FLOW[$task->status], true)) {
            $from = WorkTask::STATUSES[$task->status];
            $to = WorkTask::STATUSES[$new];

            return $this->detail(UiLang::tr($request,
                "مينفعش تنقل المهمة من «{$from}» إلى «{$to}».",
                "The task cannot move from «{$from}» to «{$to}»."));
        }
        if ($task->status === 'done' && ! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($new === 'in_progress' && $task->status === 'pending') {
            if ($task->responsible_id === null) {
                return $this->detail(UiLang::tr($request,
                    'حدد الفني المسؤول الأول قبل ما تبدأ المهمة.',
                    'Pick the responsible technician before starting the task.'));
            }
            if (in_array($task->workOrder->status, self::CLOSED_WO, true)) {
                return $this->detail(UiLang::tr($request, 'أمر الشغل اتقفل.', 'The work order is closed.'));
            }
        }
        $before = ['status' => $task->status];
        $now = now();
        if ($new === 'in_progress') {
            if ($task->status === 'pending') {
                $task->started_at = $now;
            }
            $task->finished_at = null;
        } elseif ($new === 'done') {
            if ($task->started_at === null) {
                $task->started_at = $now;
            }
            $task->finished_at = $now;
        }
        $task->status = $new;
        $task->save();
        $this->audit->log($request, 'task_status', $task, "{$task->workOrder->number}: {$task->title}", $before, ['status' => $new]);

        return response()->json(self::task($task));
    }

    // ---------------------------------------------------------------- quality

    public function qualityIndex(WorkOrder $workOrder): JsonResponse
    {
        return response()->json($workOrder->qualityReviews()->with('reviewer')->get()->map(fn ($r) => self::review($r))->values());
    }

    public function qualityStore(Request $request, WorkOrder $workOrder): JsonResponse
    {
        if (in_array($workOrder->status, self::CLOSED_WO, true)) {
            return $this->detail(UiLang::tr($request,
                'أمر الشغل ده اتقفل، مينفعش تتسجل عليه مراجعة جودة.',
                'This work order is closed, so a quality review cannot be recorded on it.'));
        }
        $result = (string) $request->input('result');
        if (! array_key_exists($result, QualityReview::RESULTS)) {
            return response()->json(['result' => [UiLang::tr($request, 'النتيجة لازم تكون مقبول أو مرفوض', 'The result must be pass or fail')]], 400);
        }
        $notes = trim((string) ($request->input('notes') ?? ''));
        if ($result === 'fail' && $notes === '') {
            return $this->detail(UiLang::tr($request, 'اكتب سبب الرفض في الملاحظات.',
                'Write the reason for the rejection in the notes.'));
        }
        if ($result === 'pass') {
            $n = $workOrder->tasks()->whereIn('status', WorkTask::OPEN)->count();
            if ($n) {
                return $this->detail(UiLang::tr($request,
                    "فيه {$n} مهمة لسه مخلصتش. اقفلها الأول قبل مراجعة الجودة.",
                    "{$n} task(s) are not finished. Close them first before the quality review."));
            }
        }
        $review = QualityReview::create(['work_order_id' => $workOrder->id, 'result' => $result,
            'notes' => $notes, 'reviewer_id' => $request->user()?->id]);
        $this->audit->log($request, 'quality_review', $review, $workOrder->number, null,
            ['result' => $result, 'notes' => mb_substr($notes, 0, 200)], objectType: 'workorder', objectId: $workOrder->id);

        return response()->json(self::review($review->fresh('reviewer')), 201);
    }

    // ---------------------------------------------------------------- productivity

    /** إنتاجية كل فني في فترة: مهام خلصت، متوسط وقت التنفيذ، الالتزام بالمواعيد، والمتأخر دلوقتي. */
    public function productivity(Request $request): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        $today = Carbon::today();
        $start = $this->parseDate($request->query('from')) ?? $today->copy()->subDays(30);
        $end = $this->parseDate($request->query('to')) ?? $today->copy();
        if ($start->gt($end)) {
            return $this->detail(UiLang::tr($request, 'تاريخ البداية بعد النهاية', 'The start date is after the end date'));
        }
        $lo = $start->copy()->startOfDay();
        $hi = $end->copy()->addDay()->startOfDay();
        $now = now();
        $rows = [];
        foreach (Technician::all() as $t) {
            $done = $t->tasks()->where('work_tasks.status', 'done')
                ->where('finished_at', '>=', $lo)->where('finished_at', '<', $hi)->get();
            $mins = $done->filter(fn ($x) => $x->started_at)
                ->map(fn ($x) => intdiv($x->finished_at->getTimestamp() - $x->started_at->getTimestamp(), 60))->values()->all();
            $withDue = $done->filter(fn ($x) => $x->due_at);
            $onTime = $withDue->filter(fn ($x) => $x->finished_at->lte($x->due_at))->count();
            $open = $t->tasks()->whereIn('work_tasks.status', WorkTask::OPEN);
            $rows[] = [
                'id' => $t->id, 'name' => $t->name,
                'specialty_label' => Technician::SPECIALTIES[$t->specialty] ?? $t->specialty,
                'status' => $t->status, 'status_label' => Technician::STATUSES[$t->status] ?? $t->status,
                'tasks_done' => $done->count(),
                'total_minutes' => array_sum($mins),
                'avg_minutes' => $mins ? (int) round(array_sum($mins) / count($mins)) : null,
                'on_time' => $onTime, 'late' => $withDue->count() - $onTime,
                'on_time_pct' => $withDue->count() ? (int) round($onTime * 100 / $withDue->count()) : null,
                'open_tasks' => (clone $open)->count(),
                'overdue_tasks' => (clone $open)->where('due_at', '<', $now)->count(),
            ];
        }
        usort($rows, fn ($a, $b) => [$b['tasks_done'], $a['name']] <=> [$a['tasks_done'], $b['name']]);

        return response()->json([
            'from' => $start->toDateString(), 'to' => $end->toDateString(), 'technicians' => $rows,
            'overdue_total' => WorkTask::whereIn('status', WorkTask::OPEN)->where('due_at', '<', $now)->count(),
        ]);
    }

    private function parseDate(mixed $raw): ?Carbon
    {
        if (! is_string($raw) || ! preg_match('/^\d{4}-\d{2}-\d{2}$/', $raw)) {
            return null;
        }
        try {
            return Carbon::createFromFormat('!Y-m-d', $raw);
        } catch (\Throwable) {
            return null;
        }
    }
}
