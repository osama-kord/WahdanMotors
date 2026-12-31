<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Services\AuditLogger;
use App\Services\WhatsAppService;
use App\Support\Money;
use App\Support\PhoneNumber;
use App\Support\Serializers;
use App\Support\UiLang;
use Carbon\Carbon;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class CustomerController extends Controller
{
    public function __construct(private WhatsAppService $whatsapp, private AuditLogger $audit)
    {
    }

    private function phoneRule(Request $request): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($request): void {
            $text = trim((string) ($value ?? ''));
            if ($text === '') {
                $fail(UiLang::tr($request, 'رقم الموبايل مطلوب', 'Phone number is required'));
                return;
            }
            if (! PhoneNumber::isValid($text)) {
                $fail(UiLang::tr($request,
                    'اكتب رقم مصري صحيح — مثال: 01012345678 أو +201012345678',
                    'Write a valid Egyptian number — example: 01012345678 or +201012345678'));
            }
        };
    }

    private function duplicateConfirmed(Request $request): bool
    {
        return in_array($request->input('confirm_duplicate'), [true, 1, '1', 'true', 'True', 'yes'], true);
    }

    private function duplicateError(Request $request, string $phone, ?int $excludeId): ?JsonResponse
    {
        $existing = Customer::whereIn('phone', PhoneNumber::variants($phone))
            ->when($excludeId, fn ($q) => $q->whereKeyNot($excludeId))
            ->orderBy('id')->first();

        if ($existing && ! $this->duplicateConfirmed($request)) {
            return response()->json([
                'phone' => [UiLang::tr($request,
                    "الرقم ده متسجل بالفعل للعميل \"{$existing->name}\" — متأكد إنك عايز عميل تاني بنفس الرقم؟",
                    "This number is already registered for customer \"{$existing->name}\" — are you sure you want another customer with the same number?")],
                'duplicate_customer' => ['id' => $existing->id, 'name' => $existing->name],
            ], 400);
        }

        return null;
    }

    public function index(Request $request): JsonResponse
    {
        $query = Customer::with(['vehicles' => fn ($v) => $v->chaperone(), 'vehicles.openWorkOrders'])->orderBy('name');
        $search = trim((string) $request->query('search', ''));

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhere('phone', 'like', '%'.$search.'%')
                    ->orWhereHas('vehicles', fn ($v) => $v
                        ->where('plate_number', 'like', '%'.$search.'%')
                        ->orWhere('make', 'like', '%'.$search.'%')
                        ->orWhere('model', 'like', '%'.$search.'%'));
            });
        }

        if (in_array((string) $request->query('favorite', ''), ['1', 'true', 'yes'], true)) {
            $query->where('is_favorite', true);
        }

        return response()->json($query->get()->map(fn (Customer $c) => Serializers::customer($c))->values());
    }

    public function show(Customer $customer): JsonResponse
    {
        return response()->json(Serializers::customer($customer));
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', $this->phoneRule($request)],
            'notes' => ['nullable', 'string'],
            'is_favorite' => ['nullable', 'boolean'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();
        $phone = PhoneNumber::clean($v['phone']);

        if ($dup = $this->duplicateError($request, $phone, null)) {
            return $dup;
        }

        $customer = Customer::create([
            'name' => $v['name'],
            'phone' => $phone,
            'notes' => $v['notes'] ?? '',
            'is_favorite' => (bool) ($v['is_favorite'] ?? false),
        ]);

        $msg = "✅ عميل جديد اتضاف!\n👤 الاسم: {$customer->name}\n📱 الموبايل: {$customer->phone}\n";
        $this->whatsapp->notifyOwnerLater($msg);

        return response()->json(Serializers::customer($customer), 201);
    }

    public function update(Request $request, Customer $customer): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', $this->phoneRule($request)],
            'notes' => ['sometimes', 'nullable', 'string'],
            'is_favorite' => ['sometimes', 'boolean'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        if (array_key_exists('phone', $v)) {
            $phone = PhoneNumber::clean($v['phone']);
            if ($phone !== $customer->phone && $dup = $this->duplicateError($request, $phone, $customer->id)) {
                return $dup;
            }
            $customer->phone = $phone;
        }
        if (array_key_exists('name', $v)) {
            $customer->name = $v['name'];
        }
        if (array_key_exists('notes', $v)) {
            $customer->notes = $v['notes'] ?? '';
        }
        if (array_key_exists('is_favorite', $v)) {
            $customer->is_favorite = (bool) $v['is_favorite'];
        }
        $customer->save();

        return response()->json(Serializers::customer($customer->refresh()));
    }

    public function destroy(Request $request, Customer $customer): JsonResponse
    {
        $label = $customer->name;
        try {
            $customer->delete();
        } catch (QueryException) {
            return response()->json(['detail' => UiLang::tr($request,
                'مش ممكن نحذف العميل ده لأن عليه أوامر شغل أو فواتير أو مقايسات مسجلة. اقفلهم أو احذفهم الأول، أو سيبه في القاعدة.',
                'This customer has work orders, invoices or quotations on record, so they cannot be deleted. Close or delete those first, or keep the customer as is.')], 400);
        }

        $this->audit->log($request, 'delete', null, $label, null, null, 'customer', $customer->id);

        return response()->json(['ok' => true]);
    }

    public function history(Customer $customer): JsonResponse
    {
        $blocks = [];
        $totalSpent = 0.0;
        $openOrders = 0;
        $unpaid = 0.0;

        $vehicles = Vehicle::where('customer_id', $customer->id)->orderBy('make')->orderBy('model')->get();
        foreach ($vehicles as $vehicle) {
            $orders = WorkOrder::where('vehicle_id', $vehicle->id)->orderBy('id')->get();
            $invoices = Invoice::where('vehicle_id', $vehicle->id)->orderBy('id')->get();

            $spent = 0.0;
            foreach ($invoices as $inv) {
                if (! in_array($inv->status, [Invoice::STATUS_VOID, Invoice::STATUS_DRAFT], true)) {
                    $spent += (float) $inv->total;
                }
                if (! in_array($inv->status, [Invoice::STATUS_PAID, Invoice::STATUS_VOID, Invoice::STATUS_DRAFT], true)) {
                    $unpaid += (float) $inv->balance;
                }
            }
            $totalSpent += $spent;
            $openOrders += $orders->filter(fn ($o) => ! in_array($o->status, [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED], true))->count();

            $blocks[] = [
                'vehicle' => Serializers::vehicle($vehicle),
                'work_orders' => $orders->map(fn ($o) => Serializers::workOrder($o))->values(),
                'invoices' => $invoices->map(fn ($i) => Serializers::invoice($i))->values(),
                'total_spent' => Money::fmt($spent),
            ];
        }

        // البيع المباشر مش على عربية، فبيتحسب للعميل نفسه
        $sales = Invoice::with(['customer', 'lines', 'payments'])->where('customer_id', $customer->id)
            ->where('direct_sale', true)->whereNull('vehicle_id')->orderBy('id')->get();
        foreach ($sales as $inv) {
            if (! in_array($inv->status, [Invoice::STATUS_VOID, Invoice::STATUS_DRAFT], true)) {
                $totalSpent += (float) $inv->total;
                $unpaid += (float) $inv->balance;
            }
        }

        return response()->json([
            'customer' => Serializers::customer($customer),
            'sales' => $sales->map(fn ($i) => Serializers::invoice($i))->values(),
            'vehicles' => $blocks,
            'totals' => [
                'total_spent' => Money::fmt($totalSpent),
                'open_work_orders' => $openOrders,
                'work_orders' => collect($blocks)->sum(fn ($b) => count($b['work_orders'])),
                'invoices' => collect($blocks)->sum(fn ($b) => count($b['invoices'])) + $sales->count(),
                'unpaid' => Money::fmt($unpaid),
            ],
        ]);
    }

    /** مواعيد الصيانة القادمة — على مستوى العربيات (UpcomingMaintenance الأصلي). */
    public function reminders(Request $request): JsonResponse
    {
        $daysRaw = $request->query('days', 30);
        $days = is_numeric($daysRaw) ? (int) $daysRaw : 30;
        $today = Carbon::today();
        $until = $today->copy()->addDays($days);

        $vehicles = Vehicle::with('customer')
            ->where(function ($q) use ($today, $until) {
                $q->where(function ($d) use ($until) {
                    $d->whereNotNull('next_maintenance_date')
                        ->whereDate('next_maintenance_date', '<=', $until);
                })->orWhere(function ($k) {
                    $k->whereNotNull('last_service_mileage')
                        ->whereNotNull('mileage')
                        ->whereColumn('mileage', '>=', \DB::raw('last_service_mileage + service_interval_km'));
                });
            })->get();

        $data = $vehicles->map(function (Vehicle $v) use ($today) {
            $due = $v->serviceDue();
            $nxt = $v->next_maintenance_date;

            return [
                'id' => $v->id,
                'customer_id' => $v->customer_id,
                'name' => $v->customer?->name,
                'phone' => $v->customer?->phone,
                'phone_kind' => PhoneNumber::kind($v->customer?->phone),
                'car' => $v->label,
                'next_maintenance_date' => $nxt?->format('Y-m-d'),
                'overdue' => ($nxt !== null && $nxt->lt($today)) || $due['km_due'],
                'days_left' => $nxt ? (int) $today->diffInDays($nxt, false) : null,
                'reasons' => $nxt && $nxt->lte($today) ? ['date'] : ($nxt ? ['soon'] : []),
                'km_due' => $due['km_due'],
                'km_left' => $due['km_left'],
                'mileage' => $v->mileage,
                'last_service_mileage' => $v->last_service_mileage,
                'interval_months' => $v->service_interval_months,
                'interval_km' => $v->service_interval_km,
            ];
        })->values();

        $sorted = $data->sortBy(fn ($r) => [$r['next_maintenance_date'] ?: $today->toDateString(), $r['id']])->values();

        return response()->json($sorted);
    }
}
