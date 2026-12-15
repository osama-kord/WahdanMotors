<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Services\WhatsAppService;
use App\Support\PhoneNumber;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Validator;

class CustomerController extends Controller
{
    public function __construct(private WhatsAppService $whatsapp)
    {
    }

    private function serialize(Customer $customer, bool $withOverdue = false): array
    {
        $date = $customer->next_maintenance_date;
        $dateString = $date === null ? null : ($date instanceof \DateTimeInterface ? $date->format('Y-m-d') : (string) $date);

        $data = [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
            'car_type' => $customer->car_type,
            'car_model' => $customer->car_model,
            'plate_number' => $customer->plate_number,
            'notes' => $customer->notes,
            'next_maintenance_date' => $dateString,
            'created_at' => $customer->created_at?->toIso8601String(),
        ];

        if ($withOverdue) {
            $data['overdue'] = $dateString !== null && $dateString < Carbon::today()->toDateString();
        }

        return $data;
    }

    private function phoneRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! PhoneNumber::isValid((string) $value)) {
                $fail('رقم الهاتف غير صحيح');
            }
        };
    }

    public function index(Request $request): JsonResponse
    {
        $query = Customer::orderBy('name');
        $search = trim((string) $request->query('search', ''));

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhere('phone', 'like', '%'.$search.'%')
                    ->orWhere('plate_number', 'like', '%'.$search.'%');
            });
        }

        return response()->json($query->get()->map(fn (Customer $c) => $this->serialize($c))->values());
    }

    public function show(Customer $customer): JsonResponse
    {
        return response()->json($this->serialize($customer));
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', $this->phoneRule()],
            'car_type' => ['required', 'string', 'max:80'],
            'car_model' => ['required', 'string', 'max:80'],
            'plate_number' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string'],
            'next_maintenance_date' => ['nullable', 'date'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $customer = Customer::create([
            'name' => $v['name'],
            'phone' => PhoneNumber::clean($v['phone']),
            'car_type' => $v['car_type'],
            'car_model' => $v['car_model'],
            'plate_number' => $v['plate_number'] ?? '',
            'notes' => $v['notes'] ?? '',
            'next_maintenance_date' => $v['next_maintenance_date'] ?? null,
        ]);

        $msg = "✅ عميل جديد اتضاف!\n"
            ."👤 الاسم: {$customer->name}\n"
            ."📱 الموبايل: {$customer->phone}\n"
            ."🚗 السيارة: {$customer->car_type} {$customer->car_model}\n";
        if ($customer->plate_number) {
            $msg .= "🔢 اللوحة: {$customer->plate_number}\n";
        }
        $this->whatsapp->notifyOwner($msg);

        return response()->json($this->serialize($customer), 201);
    }

    public function update(Request $request, Customer $customer): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', $this->phoneRule()],
            'car_type' => ['sometimes', 'required', 'string', 'max:80'],
            'car_model' => ['sometimes', 'required', 'string', 'max:80'],
            'plate_number' => ['sometimes', 'nullable', 'string', 'max:20'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'next_maintenance_date' => ['sometimes', 'nullable', 'date'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        if (array_key_exists('phone', $v)) {
            $customer->phone = PhoneNumber::clean($v['phone']);
        }
        foreach (['name', 'car_type', 'car_model', 'plate_number', 'notes', 'next_maintenance_date'] as $field) {
            if (array_key_exists($field, $v)) {
                $default = ($field === 'plate_number' || $field === 'notes') ? '' : null;
                $customer->{$field} = $v[$field] ?? $default;
            }
        }
        $customer->save();

        return response()->json($this->serialize($customer));
    }

    public function destroy(Customer $customer): JsonResponse
    {
        $customer->delete();

        return response()->json(['ok' => true]);
    }

    public function reminders(Request $request): JsonResponse
    {
        $daysRaw = $request->query('days', 30);
        $days = is_numeric($daysRaw) ? (int) $daysRaw : 30;
        $days = max(-3650, min(3650, $days));

        $until = Carbon::today()->addDays($days)->toDateString();

        $customers = Customer::whereNotNull('next_maintenance_date')
            ->whereDate('next_maintenance_date', '<=', $until)
            ->orderBy('next_maintenance_date')
            ->get();

        return response()->json(
            $customers->map(fn (Customer $c) => $this->serialize($c, true))->values()
        );
    }
}
