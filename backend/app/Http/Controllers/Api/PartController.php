<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Part;
use App\Models\StockMovement;
use App\Services\AuditLogger;
use App\Support\Serializers;
use App\Support\UiLang;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class PartController extends Controller
{
    public function __construct(private AuditLogger $audit)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Part::orderBy('name_ar');
        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name_ar', 'like', "%{$search}%")
                    ->orWhere('name_en', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%");
            });
        }
        if ($request->query('low') === '1') {
            $query->whereColumn('stock_qty', '<=', 'reorder_level');
        }

        return response()->json($query->get()->map(fn ($p) => Serializers::part($p))->values());
    }

    public function store(Request $request): JsonResponse
    {
        $en = UiLang::lang($request) === 'en';
        $data = $request->all();

        $opening = 0;
        if (array_key_exists('stock_qty', $data)) {
            $raw = $data['stock_qty'];
            if (! is_numeric($raw) || (float) $raw != (int) (float) $raw) {
                return response()->json(['stock_qty' => [$en ? 'The opening stock must be a whole number' : 'الرصيد الافتتاحي لازم يكون رقم صحيح']], 400);
            }
            $opening = (int) $raw;
            if ($opening < 0) {
                return response()->json(['stock_qty' => [$en ? 'The opening stock cannot be negative' : 'الرصيد الافتتاحي مينفعش يكون بالسالب']], 400);
            }
        }

        $validator = Validator::make($data, [
            'code' => ['required', 'string', 'max:40', 'unique:parts,code'],
            'name_ar' => ['required', 'string', 'max:120'],
            'name_en' => ['nullable', 'string', 'max:120'],
            'unit' => ['nullable', 'string', 'max:20'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0'],
            'reorder_level' => ['nullable', 'integer', 'min:0'],
            'warranty_days' => ['nullable', 'integer', 'min:0'],
            'location' => ['nullable', 'string', 'max:60'],
            'is_active' => ['nullable', 'boolean'],
        ], [
            'cost_price.min' => $en ? 'The cost price cannot be negative' : 'سعر التكلفة مينفعش يكون بالسالب',
            'cost_price.numeric' => $en ? 'The cost price must be a number' : 'سعر التكلفة لازم يكون رقم',
            'sale_price.min' => $en ? 'The sale price cannot be negative' : 'سعر البيع مينفعش يكون بالسالب',
            'sale_price.numeric' => $en ? 'The sale price must be a number' : 'سعر البيع لازم يكون رقم',
            'reorder_level.min' => $en ? 'The reorder level cannot be negative' : 'حد إعادة الطلب مينفعش يكون بالسالب',
            'reorder_level.integer' => $en ? 'The reorder level must be a whole number' : 'حد إعادة الطلب لازم يكون رقم صحيح',
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();
        $part = Part::create([
            'code' => $v['code'],
            'name_ar' => $v['name_ar'],
            'name_en' => $v['name_en'] ?? '',
            'unit' => $v['unit'] ?? 'قطعة',
            'cost_price' => $v['cost_price'] ?? 0,
            'sale_price' => $v['sale_price'] ?? 0,
            'reorder_level' => $v['reorder_level'] ?? 3,
            'warranty_days' => $v['warranty_days'] ?? 0,
            'location' => $v['location'] ?? '',
            'is_active' => $v['is_active'] ?? true,
            'stock_qty' => 0,
        ]);

        if ($opening > 0) {
            $part->stock_qty = $opening;
            $part->save();
            StockMovement::create([
                'part_id' => $part->id, 'kind' => 'in', 'quantity' => $opening, 'reason' => 'رصيد افتتاحي',
            ]);
            $this->audit->log($request, 'stock_change', $part, $part->name_ar,
                ['stock_qty' => 0], ['stock_qty' => $opening, 'reason' => 'رصيد افتتاحي']);
        }

        return response()->json(Serializers::part($part), 201);
    }

    public function show(Part $part): JsonResponse
    {
        return response()->json(Serializers::part($part));
    }

    public function update(Request $request, Part $part): JsonResponse
    {
        if ($request->has('stock_qty')) {
            $detail = UiLang::tr($request,
                'الرصيد مابيتعدلش من هنا. سجّل حركة مخزن (إضافة أو صرف أو جرد) عشان يفضل مسجل مين غيّر الرصيد وليه.',
                'The stock is not edited here. Record a stock movement (in, out or count) so who changed the stock and why stays on record.');

            return response()->json(['detail' => $detail], 400);
        }

        $en = UiLang::lang($request) === 'en';
        $validator = Validator::make($request->all(), [
            'code' => ['sometimes', 'string', 'max:40', Rule::unique('parts', 'code')->ignore($part->id)],
            'name_ar' => ['sometimes', 'string', 'max:120'],
            'name_en' => ['nullable', 'string', 'max:120'],
            'unit' => ['nullable', 'string', 'max:20'],
            'cost_price' => ['nullable', 'numeric', 'min:0'],
            'sale_price' => ['nullable', 'numeric', 'min:0'],
            'reorder_level' => ['nullable', 'integer', 'min:0'],
            'warranty_days' => ['nullable', 'integer', 'min:0'],
            'location' => ['nullable', 'string', 'max:60'],
            'is_active' => ['nullable', 'boolean'],
        ], [
            'cost_price.min' => $en ? 'The cost price cannot be negative' : 'سعر التكلفة مينفعش يكون بالسالب',
            'sale_price.min' => $en ? 'The sale price cannot be negative' : 'سعر البيع مينفعش يكون بالسالب',
            'reorder_level.min' => $en ? 'The reorder level cannot be negative' : 'حد إعادة الطلب مينفعش يكون بالسالب',
        ]);
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        // خانة اتمسحت بتوصل null، والأعمدة مبتقبلهاش: بترجع لنفس قيم الإضافة
        $defaults = ['name_en' => '', 'unit' => 'قطعة', 'cost_price' => 0, 'sale_price' => 0,
            'reorder_level' => 3, 'warranty_days' => 0, 'location' => '', 'is_active' => true];
        $part->fill(collect($validator->validated())->map(fn ($v, $k) => $v ?? $defaults[$k] ?? null)->all());
        $part->save();

        return response()->json(Serializers::part($part));
    }

    public function destroy(Request $request, Part $part): JsonResponse
    {
        $tr = fn (string $ar, string $en): string => UiLang::tr($request, $ar, $en);
        $history = $part->movements()
            ->whereNot(function ($q) {
                $q->where('reason', 'رصيد افتتاحي')->whereNull('work_order_id')->where('kind', 'in');
            });
        if ($history->exists() || $part->movements()->count() > 1) {
            return response()->json(['detail' => $tr(
                'مش ممكن نحذف القطعة دي لأن عليها حركات مخزن (توريد أو صرف أو جرد). الحذف هيمسح سجل الحركات.',
                'This part has stock movements (receive, issue or count), so it cannot be deleted. Deleting would erase that history.'
            )], 400);
        }

        try {
            $part->delete();
        } catch (QueryException) {
            return response()->json(['detail' => $tr(
                'مش ممكن نحذف القطعة دي لأنها مصروفة على أوامر شغل. خليها غير متاحة بدل ما تحذفها.',
                'This part is used on work orders, so it cannot be deleted. Make it inactive instead of deleting it.'
            )], 400);
        }

        $this->audit->log($request, 'delete', $part, $part->name_ar, ['label' => $part->name_ar],
            objectType: 'part', objectId: $part->id);

        return response()->json(null, 204);
    }

    public function adjust(Request $request, Part $part): JsonResponse
    {
        $en = UiLang::lang($request) === 'en';
        $tr = fn (string $ar, string $english): string => $en ? $english : $ar;
        $kind = (string) $request->input('kind', '');
        if (! in_array($kind, ['in', 'out', 'adjust'], true)) {
            return response()->json(['detail' => $tr('نوع الحركة غير صحيح', 'Invalid movement type')], 400);
        }
        $rawQty = $request->input('quantity');
        if (! is_numeric($rawQty) || (float) $rawQty != (int) (float) $rawQty) {
            return response()->json(['detail' => $tr('الكمية غير صحيحة', 'Invalid quantity')], 400);
        }
        $qty = (int) $rawQty;
        if ($qty <= 0) {
            return response()->json(['detail' => $tr('الكمية لازم تكون أكبر من صفر', 'The quantity must be greater than zero')], 400);
        }

        $before = $part->stock_qty;
        if ($kind === 'in') {
            $part->stock_qty += $qty;
        } elseif ($kind === 'out') {
            if ($part->stock_qty < $qty) {
                return response()->json(['detail' => $tr("الرصيد المتاح {$part->stock_qty} فقط", "Only {$part->stock_qty} left in stock")], 400);
            }
            $part->stock_qty -= $qty;
        } else {
            $part->stock_qty = $qty;
        }
        $part->save();

        $reason = (string) ($request->input('reason') ?? '');
        $movement = StockMovement::create([
            'part_id' => $part->id, 'kind' => $kind, 'quantity' => $qty, 'reason' => $reason,
        ]);
        $this->audit->log($request, 'stock_change', $part, $part->name_ar,
            ['stock_qty' => $before],
            ['stock_qty' => $part->stock_qty, 'kind' => $kind, 'quantity' => $qty, 'reason' => $reason]);

        return response()->json([
            'part' => Serializers::part($part),
            'movement' => Serializers::movement($movement),
        ]);
    }

    public function movements(Request $request, Part $part): JsonResponse
    {
        $limit = (int) ($request->query('limit') ?: 10);
        $limit = max(1, min($limit, 50));

        return response()->json($part->movements()->with('workOrder')
            ->orderByDesc('created_at')->orderByDesc('id')->limit($limit)->get()
            ->map(fn ($m) => Serializers::movement($m))->values());
    }
}
