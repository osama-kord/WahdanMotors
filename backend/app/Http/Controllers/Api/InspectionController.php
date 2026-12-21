<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Inspection;
use App\Models\InspectionItem;
use App\Models\InspectionPhoto;
use App\Models\InspectionTemplate;
use App\Models\InspectionTemplateItem;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Services\AuditLogger;
use App\Support\ImageUpload;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

/**
 * الفحص والتشخيص: قوائم فحص حسب نوع العربية، حالة كل بند وخطورته، صور وملاحظات،
 * تقرير يتشارك مع العميل، وتوثيق حالة العربية عند الاستلام والتسليم.
 */
class InspectionController extends Controller
{
    private const MAX_PHOTOS = 30;

    private const DEFAULT_ITEMS = [
        'engine' => ['زيت المحرك ومستواه', 'تسريب زيت أو مياه', 'سير الكاتينة / التايمنج', 'البوجيهات', 'صوت المحرك وثباته', 'فلتر الهواء'],
        'gearbox' => ['زيت الفتيس', 'تعشيق التروس / تغيير السرعات', 'الدبرياج', 'تسريب من الفتيس'],
        'suspension' => ['مساعدين أمامي', 'مساعدين خلفي', 'مفاصل العفشة (ظفر وبلية)', 'جلب ومقصات', 'عمود التوازن', 'جريدة / دركسيون'],
        'brakes' => ['تيل فرامل أمامي', 'تيل فرامل خلفي', 'أقراص / طنابير', 'زيت الفرامل', 'فرامل اليد'],
        'electrical' => ['البطارية', 'الدينامو والمارش', 'الإضاءة', 'لمبات التحذير على الطبلون', 'الإشارات والكلاكس'],
        'ac' => ['شغل التكييف وتبريده', 'كمبروسر التكييف', 'فلتر التكييف', 'غاز التكييف'],
        'tyres' => ['كاوتش أمامي يمين وشمال', 'كاوتش خلفي يمين وشمال', 'ضغط الهواء', 'الاستبن', 'ظبط الزوايا / الترصيص'],
    ];

    private const EXTRA = [
        'suv' => ['suspension' => ['نظام الدفع الرباعي']],
        'pickup' => ['suspension' => ['مقصات الحمولة / الأوراق'], 'gearbox' => ['الكردان']],
        'van' => ['suspension' => ['أوراق الشاسيه'], 'ac' => ['تكييف الركاب الخلفي']],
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

    /** بيعمل قوائم الفحص الافتراضية لو مش موجودة (بالاسم). بيرجّع عدد القوائم الجديدة. */
    public static function seedDefaults(): int
    {
        $created = 0;
        foreach (Vehicle::TYPES as $vt => $label) {
            if ($vt === 'motorcycle') {
                $data = ['engine' => ['زيت المحرك', 'السلسلة والسبروكت'], 'brakes' => ['تيل الفرامل', 'زيت الفرامل'],
                    'electrical' => ['البطارية', 'الإضاءة'], 'tyres' => ['الكاوتش الأمامي', 'الكاوتش الخلفي'],
                    'suspension' => ['الشوك الأمامي', 'المساعدين الخلفي']];
            } else {
                $data = self::DEFAULT_ITEMS;
                foreach (self::EXTRA[$vt] ?? [] as $system => $names) {
                    $data[$system] = array_merge($data[$system], $names);
                }
            }
            $tpl = InspectionTemplate::firstOrNew(['name' => "فحص شامل - {$label}", 'vehicle_type' => $vt]);
            if (! $tpl->exists) {
                $tpl->save();
                $created++;
                $pos = 0;
                foreach (array_keys(Inspection::SYSTEMS) as $system) {
                    foreach ($data[$system] ?? [] as $name) {
                        InspectionTemplateItem::create(['inspection_template_id' => $tpl->id, 'system' => $system,
                            'name' => $name, 'position' => $pos++]);
                    }
                }
            }
        }

        return $created;
    }

    // ---------------------------------------------------------------- serializers

    private static function photo(InspectionPhoto $p): array
    {
        return [
            'id' => $p->id, 'item' => $p->inspection_item_id, 'url' => $p->url, 'thumb_url' => ImageUpload::thumbUrl($p->path),
            'caption' => $p->caption, 'created_at' => $p->created_at?->toIso8601String(),
        ];
    }

    private static function item(InspectionItem $i): array
    {
        return [
            'id' => $i->id, 'system' => $i->system, 'system_label' => Inspection::SYSTEMS[$i->system] ?? $i->system,
            'name' => $i->name, 'position' => $i->position, 'condition' => $i->condition,
            'condition_label' => InspectionItem::CONDITIONS[$i->condition] ?? $i->condition,
            'severity' => $i->severity, 'severity_label' => InspectionItem::SEVERITIES[$i->severity] ?? '',
            'notes' => $i->notes,
            'photos' => $i->photos->map(fn ($p) => self::photo($p))->values(),
        ];
    }

    public static function inspection(Inspection $ins, bool $full = true): array
    {
        $ins->loadMissing(['customer', 'vehicle', 'workOrder', 'template', 'items.photos', 'photos']);
        $data = [
            'id' => $ins->id, 'number' => $ins->number, 'public_token' => $ins->public_token,
            'work_order' => $ins->work_order_id, 'work_order_number' => $ins->workOrder?->number ?? '',
            'vehicle' => $ins->vehicle_id, 'vehicle_label' => $ins->vehicle?->label, 'vehicle_plate' => $ins->vehicle?->plate_number ?? '',
            'customer' => $ins->customer_id, 'customer_name' => $ins->customer?->name,
            'customer_phone' => $ins->customer?->phone,
            'template' => $ins->inspection_template_id, 'template_name' => $ins->template?->name ?? '',
            'stage' => $ins->stage, 'stage_label' => Inspection::STAGES[$ins->stage] ?? $ins->stage,
            'status' => $ins->status, 'status_label' => Inspection::STATUSES[$ins->status] ?? $ins->status,
            'mileage' => $ins->mileage, 'fuel_level' => $ins->fuel_level,
            'fuel_label' => Inspection::FUEL[$ins->fuel_level] ?? '',
            'warning_lights' => $ins->warning_lights, 'exterior_notes' => $ins->exterior_notes,
            'belongings' => $ins->belongings, 'summary' => $ins->summary, 'inspector' => $ins->inspector,
            'shared_at' => $ins->shared_at?->toIso8601String(), 'completed_at' => $ins->completed_at?->toIso8601String(),
            'created_by' => $ins->created_by, 'created_at' => $ins->created_at?->toIso8601String(),
            'counts' => $ins->faultCounts(),
        ];
        if ($full) {
            $data['items'] = $ins->items->map(fn ($i) => self::item($i))->values();
            $data['photos'] = $ins->photos->whereNull('inspection_item_id')->map(fn ($p) => self::photo($p))->values();
        }

        return $data;
    }

    private static function templateItem(InspectionTemplateItem $i): array
    {
        return [
            'id' => $i->id, 'system' => $i->system, 'system_label' => Inspection::SYSTEMS[$i->system] ?? $i->system,
            'name' => $i->name, 'position' => $i->position, 'is_active' => (bool) $i->is_active,
        ];
    }

    private static function template(InspectionTemplate $t): array
    {
        return [
            'id' => $t->id, 'name' => $t->name, 'vehicle_type' => $t->vehicle_type,
            'vehicle_type_label' => Vehicle::TYPES[$t->vehicle_type] ?? '',
            'is_active' => (bool) $t->is_active,
            'items' => $t->items->map(fn ($i) => self::templateItem($i))->values(),
        ];
    }

    // ---------------------------------------------------------------- templates (قراءة للموظفين، تعديل للمدير)

    public function templatesIndex(): JsonResponse
    {
        return response()->json(InspectionTemplate::with('items')->orderBy('vehicle_type')->orderBy('name')->get()
            ->map(fn ($t) => self::template($t))->values());
    }

    private function templateErrors(Request $request, array $data, bool $partial): array
    {
        $v = Validator::make($data, [
            'name' => [$partial ? 'sometimes' : 'required', 'string', 'max:80'],
            'vehicle_type' => ['sometimes', 'nullable', 'in:,'.implode(',', array_keys(Vehicle::TYPES))],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        return $v->errors()->toArray();
    }

    public function templatesStore(Request $request): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($errors = $this->templateErrors($request, $request->all(), false)) {
            return response()->json($errors, 400);
        }
        $t = InspectionTemplate::create([
            'name' => trim($request->input('name')),
            'vehicle_type' => (string) ($request->input('vehicle_type') ?? ''),
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
        ]);

        return response()->json(self::template($t->load('items')), 201);
    }

    public function templateShow(InspectionTemplate $template): JsonResponse
    {
        return response()->json(self::template($template->load('items')));
    }

    public function templateUpdate(Request $request, InspectionTemplate $template): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($errors = $this->templateErrors($request, $request->all(), true)) {
            return response()->json($errors, 400);
        }
        if ($request->has('name')) {
            $template->name = trim($request->input('name'));
        }
        if ($request->has('vehicle_type')) {
            $template->vehicle_type = (string) ($request->input('vehicle_type') ?? '');
        }
        if ($request->has('is_active')) {
            $template->is_active = $request->boolean('is_active');
        }
        $template->save();

        return response()->json(self::template($template->load('items')));
    }

    public function templateDestroy(Request $request, InspectionTemplate $template): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        $label = $template->name;
        $id = $template->id;
        $template->delete();
        $this->audit->log($request, 'delete', null, $label, ['label' => $label], objectType: 'inspectiontemplate', objectId: $id);

        return response()->json(null, 204);
    }

    public function templateItemStore(Request $request, InspectionTemplate $template): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        $v = Validator::make($request->all(), [
            'system' => ['required', 'in:'.implode(',', array_keys(Inspection::SYSTEMS))],
            'name' => ['required', 'string', 'max:120'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        if ($v->fails()) {
            return response()->json($v->errors()->toArray(), 400);
        }
        $last = $template->items()->reorder()->orderByDesc('position')->first();
        $item = InspectionTemplateItem::create([
            'inspection_template_id' => $template->id, 'system' => $request->input('system'),
            'name' => trim($request->input('name')), 'position' => $last ? $last->position + 1 : 0,
            'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
        ]);

        return response()->json(self::templateItem($item), 201);
    }

    public function templateItemUpdate(Request $request, InspectionTemplate $template, int $item): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        $row = InspectionTemplateItem::where('inspection_template_id', $template->id)->findOrFail($item);
        $v = Validator::make($request->all(), [
            'system' => ['sometimes', 'in:'.implode(',', array_keys(Inspection::SYSTEMS))],
            'name' => ['sometimes', 'string', 'max:120'],
            'position' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
        if ($v->fails()) {
            return response()->json($v->errors()->toArray(), 400);
        }
        $row->fill($v->validated())->save();

        return response()->json(self::templateItem($row));
    }

    public function templateItemDestroy(Request $request, InspectionTemplate $template, int $item): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        InspectionTemplateItem::where('inspection_template_id', $template->id)->findOrFail($item)->delete();

        return response()->json(null, 204);
    }

    public function templatesSeed(Request $request): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }

        return response()->json(['created' => self::seedDefaults()]);
    }

    // ---------------------------------------------------------------- inspections

    private function lockedResponse(Inspection $ins, Request $request): ?JsonResponse
    {
        if ($ins->status === 'completed') {
            return $this->detail(UiLang::tr($request, 'الفحص ده اتقفل. اطلب من المدير يعيد فتحه لو محتاج تعدّل.',
                'This inspection is completed. Ask the admin to reopen it if you need to change it.'));
        }

        return null;
    }

    public function index(Request $request): JsonResponse
    {
        $qs = Inspection::with(['customer', 'vehicle', 'workOrder', 'template', 'items'])
            ->orderByDesc('created_at')->orderByDesc('id');
        foreach (['vehicle' => 'vehicle_id', 'work_order' => 'work_order_id', 'customer' => 'customer_id',
            'stage' => 'stage', 'status' => 'status'] as $key => $field) {
            if ($val = $request->query($key)) {
                $qs->where($field, $val);
            }
        }
        $s = trim((string) $request->query('search', ''));
        if ($s !== '') {
            $qs->where(function ($q) use ($s) {
                $q->where('number', 'like', "%{$s}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$s}%"))
                    ->orWhereHas('vehicle', fn ($v) => $v->where('plate_number', 'like', "%{$s}%"));
            });
        }

        return response()->json($qs->get()->map(fn ($i) => self::inspection($i, false))->values());
    }

    private function fieldRules(bool $partial): array
    {
        return [
            'vehicle' => [$partial ? 'sometimes' : 'required', 'integer', 'exists:vehicles,id'],
            'work_order' => ['sometimes', 'nullable', 'integer', 'exists:work_orders,id'],
            'template' => ['sometimes', 'nullable', 'integer', 'exists:inspection_templates,id'],
            'stage' => ['sometimes', 'in:'.implode(',', array_keys(Inspection::STAGES))],
            'mileage' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'fuel_level' => ['sometimes', 'nullable', 'in:,'.implode(',', array_filter(array_keys(Inspection::FUEL)))],
            'warning_lights' => ['sometimes', 'nullable', 'string', 'max:200'],
            'exterior_notes' => ['sometimes', 'nullable', 'string'],
            'belongings' => ['sometimes', 'nullable', 'string', 'max:200'],
            'summary' => ['sometimes', 'nullable', 'string'],
            'inspector' => ['sometimes', 'nullable', 'string', 'max:80'],
        ];
    }

    /** العربية وأمر الشغل لازم يتفقوا. */
    private function crossErrors(Request $request, ?Vehicle $vehicle, ?WorkOrder $wo, ?Inspection $inst, array $data): array
    {
        if ($inst && array_key_exists('vehicle', $data) && (int) $data['vehicle'] !== $inst->vehicle_id) {
            return ['vehicle' => [UiLang::tr($request, 'مينفعش تغيّر العربية بعد بدء الفحص.',
                'The vehicle cannot be changed once the inspection started.')]];
        }
        if ($wo && $vehicle && $wo->vehicle_id && $wo->vehicle_id !== $vehicle->id) {
            return ['work_order' => [UiLang::tr($request, 'أمر الشغل ده على عربية تانية.', 'That work order is for a different vehicle.')]];
        }
        if ($wo && $vehicle && $wo->customer_id !== $vehicle->customer_id) {
            return ['work_order' => [UiLang::tr($request, 'أمر الشغل ده لعميل تاني.', 'That work order is for a different customer.')]];
        }

        return [];
    }

    private function textFields(array $v): array
    {
        $out = [];
        foreach (['stage', 'mileage', 'fuel_level', 'warning_lights', 'exterior_notes', 'belongings', 'summary', 'inspector'] as $f) {
            if (array_key_exists($f, $v)) {
                $out[$f] = $f === 'mileage' ? $v[$f] : (string) ($v[$f] ?? '');
            }
        }

        return $out;
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), $this->fieldRules(false));
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        $vehicle = Vehicle::findOrFail($v['vehicle']);
        $wo = ! empty($v['work_order']) ? WorkOrder::find($v['work_order']) : null;
        if ($errors = $this->crossErrors($request, $vehicle, $wo, null, $v)) {
            return response()->json($errors, 400);
        }
        $tpl = ! empty($v['template']) ? InspectionTemplate::find($v['template']) : null;
        $stage = $v['stage'] ?? 'diagnosis';

        $ins = DB::transaction(function () use ($request, $v, $vehicle, $wo, $tpl, $stage) {
            if ($tpl === null && $stage === 'diagnosis' && ! $request->boolean('no_template')) {
                // قاعدة جديدة مفيهاش قوائم: نحمّل الافتراضية بدل ما الفحص يطلع من غير بنود
                if (! InspectionTemplate::where('is_active', true)->exists()) {
                    self::seedDefaults();
                }
                $tpl = InspectionTemplate::where('is_active', true)->where('vehicle_type', (string) $vehicle->vehicle_type)->first()
                    ?? InspectionTemplate::where('is_active', true)->where('vehicle_type', '')->first()
                    ?? InspectionTemplate::where('is_active', true)->where('vehicle_type', 'passenger')->first();
            }
            $fields = $this->textFields($v);
            if (($fields['mileage'] ?? null) === null) {
                $fields['mileage'] = ($wo && $wo->mileage_in) ? $wo->mileage_in : $vehicle->mileage;
            }
            $ins = Inspection::create($fields + [
                'vehicle_id' => $vehicle->id, 'customer_id' => $vehicle->customer_id,
                'work_order_id' => $wo?->id, 'inspection_template_id' => $tpl?->id, 'stage' => $stage,
                'created_by' => $request->user()?->username ?? '',
            ]);
            if ($tpl) {
                foreach ($tpl->items()->where('is_active', true)->get() as $ti) {
                    InspectionItem::create(['inspection_id' => $ins->id, 'inspection_template_item_id' => $ti->id,
                        'system' => $ti->system, 'name' => $ti->name, 'position' => $ti->position]);
                }
            }
            $this->audit->log($request, 'inspection_create', $ins, $ins->number, null,
                ['stage' => $ins->stage, 'vehicle' => $vehicle->label, 'items' => $ins->items()->count()]);

            return $ins;
        });

        return response()->json(self::inspection($ins->fresh()), 201);
    }

    public function show(Inspection $inspection): JsonResponse
    {
        return response()->json(self::inspection($inspection));
    }

    public function update(Request $request, Inspection $inspection): JsonResponse
    {
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        $validator = Validator::make($request->all(), $this->fieldRules(true));
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        $wo = array_key_exists('work_order', $v) ? ($v['work_order'] ? WorkOrder::find($v['work_order']) : null) : $inspection->workOrder;
        if ($errors = $this->crossErrors($request, $inspection->vehicle, $wo, $inspection, $v)) {
            return response()->json($errors, 400);
        }
        $inspection->fill($this->textFields($v));
        if (array_key_exists('work_order', $v)) {
            $inspection->work_order_id = $wo?->id;
        }
        if (array_key_exists('template', $v)) {
            $inspection->inspection_template_id = $v['template'];
        }
        $inspection->save();

        return response()->json(self::inspection($inspection->fresh()));
    }

    public function destroy(Request $request, Inspection $inspection): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($inspection->status !== 'draft' || $inspection->shared_at) {
            return $this->detail(UiLang::tr($request,
                'مينفعش تحذف فحص اتقفل أو اتشارك مع العميل.',
                'An inspection that was completed or shared with the customer cannot be deleted.'));
        }
        foreach ($inspection->photos as $p) {
            ImageUpload::delete($p->path);
        }
        $before = ['status' => $inspection->status, 'stage' => $inspection->stage];
        $label = $inspection->number;
        $id = $inspection->id;
        $inspection->delete();
        $this->audit->log($request, 'delete', null, $label, $before, objectType: 'inspection', objectId: $id);

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- items

    public function itemStore(Request $request, Inspection $inspection): JsonResponse
    {
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        $name = trim((string) ($request->input('name') ?? ''));
        $system = $request->input('system') ?: 'other';
        if ($name === '') {
            return $this->detail(UiLang::tr($request, 'اكتب اسم البند', 'Write the item name'));
        }
        if (! array_key_exists($system, Inspection::SYSTEMS)) {
            return $this->detail(UiLang::tr($request, 'المنظومة مش صحيحة', 'Invalid system'));
        }
        $last = $inspection->items()->reorder()->orderByDesc('position')->first();
        $item = InspectionItem::create(['inspection_id' => $inspection->id, 'system' => $system,
            'name' => mb_substr($name, 0, 120), 'position' => $last ? $last->position + 1 : 0]);

        return response()->json(self::item($item->load('photos')), 201);
    }

    public function itemUpdate(Request $request, Inspection $inspection, int $item): JsonResponse
    {
        $row = InspectionItem::where('inspection_id', $inspection->id)->findOrFail($item);
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        // الحالة والخطورة: العطل (متابعة/إصلاح) لازم له خطورة، والسليم من غير خطورة
        $condition = $request->has('condition') ? (string) $request->input('condition') : $row->condition;
        $severity = $request->has('severity') ? (string) ($request->input('severity') ?? '') : $row->severity;
        if (! array_key_exists($condition, InspectionItem::CONDITIONS)) {
            return $this->detail(UiLang::tr($request, 'الحالة مش صحيحة', 'Invalid condition'));
        }
        if (! array_key_exists($severity, InspectionItem::SEVERITIES)) {
            return $this->detail(UiLang::tr($request, 'درجة الخطورة مش صحيحة', 'Invalid severity'));
        }
        if (in_array($condition, ['follow_up', 'repair'], true) && $severity === '') {
            return $this->detail(UiLang::tr($request, 'حدد درجة الخطورة للعطل', 'Set the severity of the fault'));
        }
        foreach (['condition', 'severity', 'notes'] as $f) {
            if ($request->has($f)) {
                $row->{$f} = (string) ($request->input($f) ?? '');
            }
        }
        if (in_array($row->condition, ['ok', 'unchecked'], true)) {
            $row->severity = '';
        }
        $row->save();

        return response()->json(self::item($row->load('photos')));
    }

    public function itemDestroy(Request $request, Inspection $inspection, int $item): JsonResponse
    {
        $row = InspectionItem::with('photos')->where('inspection_id', $inspection->id)->findOrFail($item);
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        foreach ($row->photos as $p) {
            ImageUpload::delete($p->path);
        }
        $row->delete();

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- photos

    public function photoStore(Request $request, Inspection $inspection): JsonResponse
    {
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        $file = $request->file('image');
        if ($file === null) {
            return $this->detail(UiLang::tr($request, 'اختار صورة', 'Choose a photo'));
        }
        $v = Validator::make(['image' => $file], ['image' => ImageUpload::rules()]);
        if ($v->fails()) {
            return $this->detail(UiLang::tr($request,
                'الملف لازم يكون صورة JPG أو PNG أو WebP (حد أقصى 5 ميجا).', 'The file must be a JPG, PNG or WebP image (5 MB max).'));
        }
        $item = null;
        if ($request->input('item')) {
            $item = InspectionItem::where('inspection_id', $inspection->id)->findOrFail($request->input('item'));
        }
        if ($inspection->photos()->count() >= self::MAX_PHOTOS) {
            return $this->detail(UiLang::tr($request,
                'الحد الأقصى '.self::MAX_PHOTOS.' صورة للفحص الواحد',
                'A maximum of '.self::MAX_PHOTOS.' photos per inspection'));
        }
        $path = ImageUpload::store($file, 'inspections', $request->file('thumb'));
        $photo = InspectionPhoto::create([
            'inspection_id' => $inspection->id, 'inspection_item_id' => $item?->id, 'path' => $path,
            'caption' => mb_substr((string) ($request->input('caption') ?? ''), 0, 200),
        ]);
        $this->audit->log($request, 'inspection_photo', $inspection, $inspection->number, null,
            ['added' => $photo->id, 'item' => $item?->name]);

        return response()->json(self::photo($photo), 201);
    }

    public function photoDestroy(Request $request, Inspection $inspection, int $photo): JsonResponse
    {
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        $row = InspectionPhoto::with('item')->where('inspection_id', $inspection->id)->findOrFail($photo);
        ImageUpload::delete($row->path);
        $this->audit->log($request, 'inspection_photo', $inspection, $inspection->number,
            ['removed' => $row->id, 'item' => $row->item?->name]);
        $row->delete();

        return response()->json(null, 204);
    }

    // ---------------------------------------------------------------- workflow

    public function complete(Request $request, Inspection $inspection): JsonResponse
    {
        if ($blocked = $this->lockedResponse($inspection, $request)) {
            return $blocked;
        }
        $pending = $inspection->items()->where('condition', 'unchecked')->count();
        if ($pending) {
            return $this->detail(UiLang::tr($request,
                "لسه {$pending} بند ما اتفحصش. افحصهم أو احذفهم الأول.",
                "{$pending} item(s) are not checked yet. Check them or delete them first."));
        }
        $inspection->status = 'completed';
        $inspection->completed_at = now();
        $inspection->save();
        $this->audit->log($request, 'inspection_complete', $inspection, $inspection->number,
            ['status' => 'draft'], ['status' => 'completed'] + $inspection->faultCounts());

        return response()->json(self::inspection($inspection->fresh()));
    }

    public function reopen(Request $request, Inspection $inspection): JsonResponse
    {
        if (! $this->isAdmin($request)) {
            return $this->adminOnly();
        }
        if ($inspection->status !== 'completed') {
            return $this->detail(UiLang::tr($request, 'الفحص لسه مفتوح.', 'The inspection is still open.'));
        }
        $wasShared = (bool) $inspection->shared_at;
        $inspection->status = 'draft';
        $inspection->completed_at = null;
        $inspection->shared_at = null; // اللينك بيتقفل لحد ما الفحص يتقفل ويتشارك تاني
        $inspection->save();
        $this->audit->log($request, 'inspection_reopen', $inspection, $inspection->number,
            ['status' => 'completed', 'shared' => $wasShared], ['status' => 'draft']);

        return response()->json(self::inspection($inspection->fresh()));
    }

    /** تعليم التقرير «متشارك»: ده اللي بيفتح لينك العميل. مفيش إرسال تلقائي. */
    public function share(Request $request, Inspection $inspection): JsonResponse
    {
        if ($inspection->status !== 'completed') {
            return $this->detail(UiLang::tr($request,
                'اقفل الفحص الأول قبل ما تشارك التقرير.',
                'Complete the inspection first before sharing the report.'));
        }
        $first = $inspection->shared_at === null;
        if ($first) {
            $inspection->shared_at = now();
            $inspection->save();
        }
        $this->audit->log($request, 'inspection_share', $inspection, $inspection->number, null, ['first_share' => $first]);

        return response()->json(self::inspection($inspection->fresh()));
    }

    // ---------------------------------------------------------------- public report

    public function publicShow(string $token): JsonResponse
    {
        $ins = Inspection::with(['customer', 'vehicle', 'workOrder', 'items.photos', 'photos'])
            ->where('public_token', $token)->whereNotNull('shared_at')->where('status', 'completed')->firstOrFail();
        $groups = [];
        foreach (Inspection::SYSTEMS as $key => $label) {
            $items = $ins->items->where('system', $key);
            if ($items->isNotEmpty()) {
                $groups[] = ['system' => $key, 'label' => $label, 'items' => $items->map(fn ($i) => [
                    'name' => $i->name, 'condition' => $i->condition,
                    'condition_label' => InspectionItem::CONDITIONS[$i->condition] ?? $i->condition,
                    'severity' => $i->severity, 'severity_label' => InspectionItem::SEVERITIES[$i->severity] ?? '',
                    'notes' => $i->notes,
                    'photos' => $i->photos->map(fn ($p) => ['url' => $p->url, 'thumb_url' => ImageUpload::thumbUrl($p->path), 'caption' => $p->caption])->values(),
                ])->values()];
            }
        }

        return response()->json([
            'number' => $ins->number, 'stage' => $ins->stage, 'stage_label' => Inspection::STAGES[$ins->stage] ?? $ins->stage,
            'customer_name' => $ins->customer?->name, 'vehicle_label' => $ins->vehicle?->label, 'vehicle_plate' => $ins->vehicle?->plate_number ?? '',
            'work_order_number' => $ins->workOrder?->number ?? '',
            'date' => ($ins->completed_at ?? $ins->created_at)->toDateString(), 'mileage' => $ins->mileage,
            'fuel_label' => Inspection::FUEL[$ins->fuel_level] ?? '', 'warning_lights' => $ins->warning_lights,
            'exterior_notes' => $ins->exterior_notes, 'belongings' => $ins->belongings, 'summary' => $ins->summary,
            'inspector' => $ins->inspector, 'counts' => $ins->faultCounts(), 'groups' => $groups,
            'photos' => $ins->photos->whereNull('inspection_item_id')
                ->map(fn ($p) => ['url' => $p->url, 'thumb_url' => ImageUpload::thumbUrl($p->path), 'caption' => $p->caption])->values(),
        ]);
    }
}
