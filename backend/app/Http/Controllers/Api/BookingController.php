<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Customer;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Services\AuditLogger;
use App\Services\Availability;
use App\Services\WhatsAppService;
use App\Support\PhoneNumber;
use App\Support\Serializers;
use App\Support\UiLang;
use Carbon\Carbon;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;

class BookingController extends Controller
{
    public function __construct(
        private WhatsAppService $whatsapp,
        private Availability $availability,
        private AuditLogger $audit
    ) {
    }

    private function serialize(Booking $booking, bool $admin = false): array
    {
        return Serializers::booking($booking, admin: $admin);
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

    private static function cleanText(mixed $value, int $limit): string
    {
        $text = preg_replace('/\s+/', ' ', mb_strtolower(trim((string) ($value ?? '')))) ?? '';

        return mb_substr($text, 0, $limit);
    }

    /**
     * ربط الحجز بعميل وسيارة في السجلات (بالموبايل واللوحة) — نفس link_customer_and_vehicle.
     */
    public function linkCustomerAndVehicle(Booking $booking): void
    {
        $carType = trim((string) ($booking->car_type ?? ''));
        $carModel = trim((string) ($booking->car_model ?? ''));
        $plate = trim((string) ($booking->plate_number ?? ''));

        if ($booking->customer_id && $booking->vehicle_id) {
            return;
        }

        $customer = $booking->customer_id
            ? Customer::find($booking->customer_id)
            : Customer::where('phone', $booking->phone)->first();
        $customer ??= Customer::create([
            'name' => $booking->customer_name,
            'phone' => $booking->phone,
        ]);

        $vehicle = $booking->vehicle_id ? Vehicle::find($booking->vehicle_id) : null;
        if ($vehicle === null) {
            if ($plate !== '') {
                $vehicle = Vehicle::where('customer_id', $customer->id)
                    ->where('plate_number', $plate)->first();
            }
            if ($vehicle === null && $carType !== '' && $carModel !== '') {
                $vehicle = Vehicle::where('customer_id', $customer->id)
                    ->whereRaw('LOWER(make) = ?', [mb_strtolower($carType)])
                    ->whereRaw('LOWER(model) = ?', [mb_strtolower($carModel)])
                    ->first();
            }
            if ($vehicle === null && ($carType !== '' || $carModel !== '' || $plate !== '')) {
                $vehicle = Vehicle::create([
                    'customer_id' => $customer->id,
                    'make' => $carType !== '' ? $carType : '—',
                    'model' => $carModel !== '' ? $carModel : '—',
                    'plate_number' => $plate,
                ]);
            } elseif ($vehicle !== null && $plate !== '' && ! $vehicle->plate_number) {
                $vehicle->plate_number = $plate;
                $vehicle->save();
            }
        }

        $booking->customer_id = $customer->id;
        $booking->vehicle_id = $vehicle?->id;
        $booking->save();
    }

    public function store(Request $request): JsonResponse
    {
        // ضغطتين ورا بعض على «تأكيد» ماينفعش يعملوا حجزين
        try {
            $dup = Booking::where('phone', PhoneNumber::clean((string) $request->input('phone', '')))
                ->where('service_id', $request->input('service'))
                ->whereDate('preferred_date', (string) $request->input('preferred_date', ''))
                ->where('preferred_time', substr((string) $request->input('preferred_time', ''), 0, 5))
                ->where('status', '!=', 'cancelled')
                ->orderBy('id')->first();
        } catch (\Throwable) {
            $dup = null;
        }
        if ($dup) {
            return response()->json($this->serialize($dup->load('service')), 200);
        }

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

        // المصدر: من الفورم، أو من باراميترات اللينك نفسه، وإلا "direct"
        $source = self::cleanText(
            $request->input('source') ?? $request->input('utm_source')
            ?? $request->query('utm_source') ?? $request->query('source'),
            60
        ) ?: 'direct';
        $booking->source = $source;
        $booking->utm_medium = self::cleanText($request->input('utm_medium') ?? $request->query('utm_medium'), 60);
        $booking->utm_campaign = self::cleanText($request->input('utm_campaign') ?? $request->query('utm_campaign'), 80);
        $booking->save();

        $this->linkCustomerAndVehicle($booking);

        $service = $booking->service;
        $dateString = $booking->preferred_date?->format('Y-m-d');
        $msg = "🔔 حجز جديد!\n"
            ."👤 الاسم: {$booking->customer_name}\n"
            ."📱 الموبايل: {$booking->phone}\n"
            ."🚗 السيارة: ".($booking->vehicle?->label ?: '—')."\n"
            ."🔧 الخدمة: ".($service?->name_ar ?? '')."\n"
            ."📅 الموعد: {$dateString} {$booking->preferred_time_formatted}\n"
            ."📣 المصدر: {$booking->source}\n"
            ."🆔 رقم الحجز: #{$booking->id}";
        $this->whatsapp->notifyOwnerLater($msg);

        return response()->json($this->serialize($booking->load('service')), 201);
    }

    public function adminIndex(Request $request): JsonResponse
    {
        $query = Booking::with(['service', 'vehicle', 'workOrder'])
            ->orderByDesc('created_at')->orderByDesc('id');

        $status = (string) $request->query('status', '');
        if (in_array($status, Booking::STATUSES, true)) {
            $query->where('status', $status);
        }

        $paginator = $query->paginate(50);

        return response()->json([
            'count' => $paginator->total(),
            'next' => $paginator->nextPageUrl(),
            'previous' => $paginator->previousPageUrl(),
            'results' => $paginator->getCollection()
                ->map(fn (Booking $b) => $this->serialize($b, admin: true))->values(),
        ]);
    }

    public function show(Booking $booking): JsonResponse
    {
        $booking->load(['service', 'vehicle', 'workOrder']);

        return response()->json($this->serialize($booking, admin: true));
    }

    public function update(Request $request, Booking $booking): JsonResponse
    {
        $data = $request->all();

        // بيانات العربية بتتغيّر من سجل العربية نفسه، مش من الحجز
        foreach (['car_type', 'car_model', 'plate_number', 'vehicle', 'vehicle_id'] as $key) {
            unset($data[$key]);
        }

        if (array_key_exists('status', $data) && $data['status'] !== $booking->status) {
            $newStatus = (string) $data['status'];
            if ($newStatus === 'converted') {
                return response()->json(['status' => [UiLang::tr($request,
                    'التحويل لأمر شغل بيتم بزرار «حوّل لأمر شغل» بس.',
                    'Use the “Convert to work order” button to convert a booking.')]], 400);
            }
            if ($booking->status === 'converted') {
                return response()->json(['status' => [UiLang::tr($request,
                    'الحجز ده اتحوّل لأمر شغل، فمينفعش تغيّر حالته.',
                    'This booking is already a work order, so its status cannot be changed.')]], 400);
            }
        }

        $validator = Validator::make($data, [
            'service' => ['sometimes', 'integer', 'exists:services,id'],
            'customer_name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', $this->phoneRule()],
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
        $before = $booking->status;

        if (array_key_exists('service', $v)) {
            $booking->service_id = (int) $v['service'];
        }
        if (array_key_exists('phone', $v)) {
            $booking->phone = PhoneNumber::clean($v['phone']);
        }
        if (array_key_exists('preferred_time', $v)) {
            $booking->preferred_time = substr((string) $v['preferred_time'], 0, 5);
        }
        foreach (['customer_name', 'notes', 'preferred_date', 'status'] as $field) {
            if (array_key_exists($field, $v)) {
                $booking->{$field} = $v[$field] ?? ($field === 'notes' ? '' : $v[$field]);
            }
        }
        $booking->save();

        if ($booking->status !== $before) {
            $this->audit->log($request, 'booking_status', $booking, "#{$booking->id} {$booking->customer_name}",
                ['status' => $before], ['status' => $booking->status]);
        }

        return response()->json($this->serialize($booking->load(['service', 'vehicle', 'workOrder']), admin: true));
    }

    /** حوّل الحجز لأمر شغل. */
    public function convert(Request $request, Booking $booking): JsonResponse
    {
        $result = DB::transaction(function () use ($request, $booking) {
            $booking->refresh();
            $existing = WorkOrder::where('booking_id', $booking->id)->first();
            if ($existing || $booking->status === 'converted') {
                return [400, [
                    'detail' => UiLang::tr($request,
                        'الحجز ده اتحوّل لأمر شغل قبل كده.',
                        'This booking was already converted to a work order.'),
                    'work_order' => $existing?->id,
                ]];
            }
            if ($booking->status === 'cancelled') {
                return [400, ['detail' => UiLang::tr($request,
                    'الحجز ده ملغي، فمينفعش يتحوّل لأمر شغل.',
                    'This booking is cancelled, so it cannot be converted to a work order.')]];
            }
            if ($booking->status === 'completed') {
                return [400, ['detail' => UiLang::tr($request,
                    'الحجز ده مكتمل بالفعل، فمينفعش يتحوّل لأمر شغل.',
                    'This booking is already completed, so it cannot be converted to a work order.')]];
            }

            $this->linkCustomerAndVehicle($booking);

            $complaint = (string) ($booking->service?->name_ar ?? '');
            if (trim((string) $booking->notes) !== '') {
                $complaint .= "\n".trim((string) $booking->notes);
            }

            $order = WorkOrder::create([
                'customer_id' => $booking->customer_id,
                'vehicle_id' => $booking->vehicle_id,
                'booking_id' => $booking->id,
                'complaint' => $complaint,
                'status' => WorkOrder::STATUS_OPEN,
            ]);

            $booking->status = 'converted';
            $booking->save();

            return [201, Serializers::workOrder($order->load(['customer', 'vehicle']))];
        });

        return response()->json($result[1], $result[0]);
    }

    /** عدد الحجوزات لكل مصدر. */
    public function sources(): JsonResponse
    {
        $rows = Booking::select('source')
            ->selectRaw('COUNT(id) as count, MAX(created_at) as last_at')
            ->groupBy('source')->get();

        $merged = [];
        foreach ($rows as $row) {
            $key = self::cleanText($row->source ?: 'direct', 60) ?: 'direct';
            if (! isset($merged[$key])) {
                $merged[$key] = ['source' => $key, 'count' => 0, 'last_at' => null];
            }
            $merged[$key]['count'] += (int) $row->count;
            if ($row->last_at && ($merged[$key]['last_at'] === null || $row->last_at > $merged[$key]['last_at'])) {
                $merged[$key]['last_at'] = $row->last_at instanceof \DateTimeInterface
                    ? $row->last_at->toIso8601String() : (string) $row->last_at;
            }
        }

        $sources = array_values($merged);
        usort($sources, fn ($a, $b) => $b['count'] <=> $a['count'] ?: strcmp($a['source'], $b['source']));

        return response()->json([
            'sources' => $sources,
            'total' => Booking::count(),
        ]);
    }
}
