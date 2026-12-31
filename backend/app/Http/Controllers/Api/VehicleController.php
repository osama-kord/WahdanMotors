<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Vehicle;
use App\Services\AuditLogger;
use App\Support\Money;
use App\Support\Serializers;
use App\Support\UiLang;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class VehicleController extends Controller
{
    public function __construct(private AuditLogger $audit)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Vehicle::with('customer')->orderBy('make')->orderBy('model');
        $customer = $request->query('customer');
        if ($customer) {
            $query->where('customer_id', $customer);
        }
        $search = trim((string) $request->query('search', ''));
        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('make', 'like', "%{$search}%")
                    ->orWhere('model', 'like', "%{$search}%")
                    ->orWhere('plate_number', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"));
            });
        }

        return response()->json($query->get()->map(fn ($v) => Serializers::vehicle($v))->values());
    }

    public function store(Request $request): JsonResponse
    {
        $errors = $this->validateVehicle($request, creating: true);
        if ($errors) {
            return response()->json($errors, 400);
        }

        $vehicle = Vehicle::create($this->payload($request));

        return response()->json(Serializers::vehicle($vehicle), 201);
    }

    public function show(Vehicle $vehicle): JsonResponse
    {
        return response()->json(Serializers::vehicle($vehicle->load('customer')));
    }

    public function update(Request $request, Vehicle $vehicle): JsonResponse
    {
        $errors = $this->validateVehicle($request, creating: false, vehicle: $vehicle);
        if ($errors) {
            return response()->json($errors, 400);
        }

        $vehicle->fill($this->payload($request, partial: true));
        $vehicle->save();

        return response()->json(Serializers::vehicle($vehicle->load('customer')));
    }

    public function destroy(Request $request, Vehicle $vehicle): JsonResponse
    {
        $label = $vehicle->label ?: 'عربية من غير بيانات';
        try {
            $vehicle->delete();
        } catch (QueryException) {
            return response()->json(['detail' => UiLang::tr($request,
                'مش ممكن نحذف العربية دي لأن عليها فحوصات مسجلة.',
                'This car has inspections on record, so it cannot be deleted.')], 400);
        }
        $this->audit->log($request, 'delete', $vehicle, $label, ['label' => $label],
            objectType: 'vehicle', objectId: $vehicle->id);

        return response()->json(null, 204);
    }

    public function history(Vehicle $vehicle): JsonResponse
    {
        $invoices = $vehicle->invoices()->get();
        $spent = Money::fmt($invoices
            ->whereNotIn('status', [Invoice::STATUS_VOID, Invoice::STATUS_DRAFT])
            ->sum(fn ($i) => (float) $i->total));

        return response()->json([
            'vehicle' => Serializers::vehicle($vehicle->load('customer')),
            'work_orders' => $vehicle->workOrders()->get()->map(fn ($wo) => Serializers::workOrder($wo))->values(),
            'invoices' => $invoices->map(fn ($i) => Serializers::invoice($i))->values(),
            'total_spent' => $spent,
        ]);
    }

    private function normalizedData(Request $request): array
    {
        $data = $request->all();
        if (array_key_exists('customer', $data) && ! array_key_exists('customer_id', $data)) {
            $data['customer_id'] = $data['customer'];
        }

        return $data;
    }

    private function payload(Request $request, bool $partial = false): array
    {
        $data = $this->normalizedData($request);
        $fields = [
            'customer_id', 'make', 'model', 'year', 'plate_number', 'vin', 'color',
            'mileage', 'last_service_mileage', 'next_maintenance_date',
            'service_interval_months', 'service_interval_km', 'vehicle_type', 'notes',
        ];
        $out = [];
        foreach ($fields as $field) {
            if (array_key_exists($field, $data)) {
                $out[$field] = $data[$field];
            } elseif (! $partial) {
                $defaults = [
                    'plate_number' => '', 'vin' => '', 'color' => '', 'vehicle_type' => '', 'notes' => '',
                    'year' => null, 'mileage' => null, 'last_service_mileage' => null, 'next_maintenance_date' => null,
                ];
                if (array_key_exists($field, $defaults)) {
                    $out[$field] = $defaults[$field];
                }
            }
        }
        foreach (['year', 'mileage', 'last_service_mileage'] as $field) {
            if (array_key_exists($field, $out) && ($out[$field] === '' || $out[$field] === null)) {
                $out[$field] = null;
            }
        }

        // Laravel بيحوّل الخانة الفاضية لـ null، والأعمدة دي نص ومبتقبلش null
        foreach (['make', 'model', 'plate_number', 'vin', 'color', 'vehicle_type', 'notes'] as $field) {
            if (array_key_exists($field, $out)) {
                $out[$field] ??= '';
            }
        }

        return $out;
    }

    private function validateVehicle(Request $request, bool $creating, ?Vehicle $vehicle = null): array
    {
        $lang = UiLang::lang($request);
        $en = $lang === 'en';
        $tr = fn (string $ar, string $english): string => $en ? $english : $ar;
        $data = $this->normalizedData($request);

        $rules = [
            'customer_id' => [$creating ? 'required' : 'sometimes', 'integer', 'exists:customers,id'],
            'make' => [$creating ? 'required' : 'sometimes', 'string', 'max:60'],
            'model' => [$creating ? 'required' : 'sometimes', 'string', 'max:60'],
            'year' => ['nullable', 'integer'],
            'plate_number' => ['nullable', 'string', 'max:20'],
            'vin' => ['nullable', 'string', 'max:40'],
            'color' => ['nullable', 'string', 'max:30'],
            'mileage' => ['nullable', 'integer', 'min:0'],
            'last_service_mileage' => ['nullable', 'integer', 'min:0'],
            'next_maintenance_date' => ['nullable', 'date'],
            'vehicle_type' => ['nullable', 'string', 'in:'.implode(',', array_keys(Vehicle::TYPES)).','],
            'notes' => ['nullable', 'string'],
        ];
        $validator = Validator::make($data, $rules);
        $errors = $validator->errors()->toArray();

        // فواصل الصيانة: مطلوبة وبنطاق محدد، والنص الفاضي مرفوض
        foreach ([
            'service_interval_months' => [1, 36, 'فاصل الصيانة بالشهور'],
            'service_interval_km' => [1000, 100000, 'فاصل الصيانة بالكيلومترات'],
        ] as $field => [$low, $high, $label]) {
            if (! array_key_exists($field, $data)) {
                // غياب الحقل تمامًا = الـ default بتاع الموديل (6 شهور / 10000 كم)
                continue;
            }
            $value = $data[$field];
            if (is_string($value) && trim($value) === '') {
                $value = null;
            }
            if ($value === null) {
                $errors[$field] = [$tr("{$label} مطلوب", "{$label} is required")];
            } elseif (! is_numeric($value) || (float) $value != (int) (float) $value) {
                $errors[$field] = [$tr("{$label} لازم يكون رقم صحيح", "{$label} must be a whole number")];
            } elseif ((int) $value < $low || (int) $value > $high) {
                $errors[$field] = [$tr("{$label} لازم يكون بين {$low} و {$high}", "{$label} must be between {$low} and {$high}")];
            }
        }

        if ($errors) {
            return $errors;
        }

        // لوحة مكررة؟
        $plateKey = self::plateKey((string) ($data['plate_number'] ?? ($vehicle?->plate_number ?? '')));
        if ($plateKey !== '') {
            $confirmed = in_array($data['confirm_duplicate'] ?? null, [true, 1, '1', 'true', 'True', 'yes'], true);
            $existing = null;
            foreach (Vehicle::where('plate_number', '!=', '')->with('customer')->get() as $other) {
                if ($vehicle !== null && $other->id === $vehicle->id) {
                    continue;
                }
                if (self::plateKey($other->plate_number) === $plateKey) {
                    $existing = $other;
                    break;
                }
            }
            if ($existing !== null && ! $confirmed) {
                $customerName = $existing->customer?->name ?? '';
                $msg = $tr(
                    "اللوحة دي متسجلة بالفعل على {$existing->make} {$existing->model} للعميل \"{$customerName}\" — متأكد إنك عايز عربية تانية بنفس اللوحة؟",
                    "This plate is already registered on {$existing->make} {$existing->model} for customer \"{$customerName}\" — are you sure you want another vehicle with the same plate?"
                );

                return [
                    'plate_number' => [$msg],
                    'duplicate_vehicle' => ['id' => $existing->id, 'customer' => $customerName],
                ];
            }
        }

        return [];
    }

    private static function plateKey(string $value): string
    {
        return mb_strtoupper(preg_replace('/\s+/', '', $value) ?? '');
    }
}
