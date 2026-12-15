<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Services\Availability;
use App\Services\WhatsAppService;
use App\Support\PhoneNumber;
use App\Support\UiLang;
use Carbon\Carbon;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class BookingController extends Controller
{
    public function __construct(private WhatsAppService $whatsapp, private Availability $availability)
    {
    }

    private function serialize(Booking $booking): array
    {
        $date = $booking->preferred_date;
        $dateString = $date instanceof \DateTimeInterface ? $date->format('Y-m-d') : (string) $date;

        return [
            'id' => $booking->id,
            'service' => (int) $booking->service_id,
            'service_name_ar' => $booking->service?->name_ar,
            'service_name_en' => $booking->service?->name_en,
            'customer_name' => $booking->customer_name,
            'phone' => $booking->phone,
            'car_type' => $booking->car_type,
            'car_model' => $booking->car_model,
            'plate_number' => $booking->plate_number,
            'notes' => $booking->notes,
            'preferred_date' => $dateString,
            'preferred_time' => $booking->preferred_time_formatted,
            'status' => $booking->status,
            'created_at' => $booking->created_at?->toIso8601String(),
        ];
    }

    private function phoneRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! PhoneNumber::isValid((string) $value)) {
                $fail('رقم الهاتف غير صحيح');
            }
        };
    }

    private function timeRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! preg_match('/^\d{2}:\d{2}(:\d{2})?$/', (string) $value)) {
                $fail('The :attribute must match the format H:i.');
            }
        };
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'service' => ['required', 'integer', 'exists:services,id'],
            'customer_name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', $this->phoneRule()],
            'car_type' => ['required', 'string', 'max:80'],
            'car_model' => ['required', 'string', 'max:80'],
            'plate_number' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string'],
            'preferred_date' => ['required', 'date', 'after_or_equal:today'],
            'preferred_time' => ['required', 'string', $this->timeRule()],
        ], [
            'preferred_date.after_or_equal' => 'لا يمكن الحجز في تاريخ سابق',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        // الميعاد لازم يكون جوه مواعيد العمل وفيه سعة (نفس check_slot في نسخة Django)
        [$slotOk, $slotReason] = $this->availability->checkSlot(
            Carbon::parse((string) $v['preferred_date']),
            substr((string) $v['preferred_time'], 0, 5),
            UiLang::lang($request)
        );
        if (! $slotOk) {
            return response()->json(['preferred_time' => [$slotReason]], 400);
        }

        $booking = Booking::create([
            'service_id' => (int) $v['service'],
            'customer_name' => $v['customer_name'],
            'phone' => PhoneNumber::clean($v['phone']),
            'car_type' => $v['car_type'],
            'car_model' => $v['car_model'],
            'plate_number' => $v['plate_number'] ?? '',
            'notes' => $v['notes'] ?? '',
            'preferred_date' => $v['preferred_date'],
            'preferred_time' => substr((string) $v['preferred_time'], 0, 5),
            'status' => 'pending',
        ]);

        $service = $booking->service;
        $date = $booking->preferred_date;
        $dateString = $date instanceof \DateTimeInterface ? $date->format('Y-m-d') : (string) $date;
        $msg = "🔔 حجز جديد!\n"
            ."👤 الاسم: {$booking->customer_name}\n"
            ."📱 الموبايل: {$booking->phone}\n"
            ."🚗 السيارة: {$booking->car_type} {$booking->car_model}\n"
            ."🔧 الخدمة: ".($service?->name_ar ?? '')."\n"
            ."📅 الموعد: {$dateString} {$booking->preferred_time_formatted}\n"
            ."🆔 رقم الحجز: #{$booking->id}";
        $this->whatsapp->notifyOwner($msg);

        return response()->json($this->serialize($booking), 201);
    }

    public function adminIndex(Request $request): JsonResponse
    {
        $query = Booking::with('service')
            ->orderByDesc('created_at')->orderByDesc('id');

        $status = (string) $request->query('status', '');
        if (in_array($status, Booking::STATUSES, true)) {
            $query->where('status', $status);
        }

        $paginator = $query->paginate(20);

        return response()->json([
            'count' => $paginator->total(),
            'next' => $paginator->nextPageUrl(),
            'previous' => $paginator->previousPageUrl(),
            'results' => $paginator->getCollection()
                ->map(fn (Booking $b) => $this->serialize($b))->values(),
        ]);
    }

    public function show(Booking $booking): JsonResponse
    {
        $booking->load('service');

        return response()->json($this->serialize($booking));
    }

    public function update(Request $request, Booking $booking): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'service' => ['sometimes', 'integer', 'exists:services,id'],
            'customer_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', $this->phoneRule()],
            'car_type' => ['sometimes', 'required', 'string', 'max:80'],
            'car_model' => ['sometimes', 'required', 'string', 'max:80'],
            'plate_number' => ['sometimes', 'nullable', 'string', 'max:20'],
            'notes' => ['sometimes', 'nullable', 'string'],
            'preferred_date' => ['sometimes', 'date', 'after_or_equal:today'],
            'preferred_time' => ['sometimes', 'string', $this->timeRule()],
            'status' => ['sometimes', 'string', 'in:'.implode(',', Booking::STATUSES)],
        ], [
            'preferred_date.after_or_equal' => 'لا يمكن الحجز في تاريخ سابق',
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        if (array_key_exists('service', $v)) {
            $booking->service_id = (int) $v['service'];
        }
        if (array_key_exists('phone', $v)) {
            $booking->phone = PhoneNumber::clean($v['phone']);
        }
        if (array_key_exists('preferred_time', $v)) {
            $booking->preferred_time = substr((string) $v['preferred_time'], 0, 5);
        }
        foreach (['customer_name', 'car_type', 'car_model', 'plate_number', 'notes', 'preferred_date', 'status'] as $field) {
            if (array_key_exists($field, $v)) {
                $booking->{$field} = $v[$field] ?? ($field === 'plate_number' || $field === 'notes' ? '' : $v[$field]);
            }
        }
        $booking->save();
        $booking->load('service');

        return response()->json($this->serialize($booking));
    }
}
