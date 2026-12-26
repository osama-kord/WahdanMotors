<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\GalleryItem;
use App\Models\Location;
use App\Models\RecoveryCode;
use App\Models\Service;
use App\Models\SiteContent;
use App\Models\WorkOrder;
use App\Support\Permissions;
use Carbon\Carbon;
use App\Services\TelegramNotifier;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * الصفحة الرئيسية للوحة التحكم: ملخص اليوم، وللمدير قائمة "كمّل بيانات موقعك".
 * طلب واحد خفيف، واللوحة بتعيد طلبه كل دقيقة عشان رقم الحجوزات الجديدة.
 */
class OverviewController extends Controller
{
    private const GALLERY_TARGET = 3;

    public function show(Request $request): JsonResponse
    {
        $today = Carbon::today();

        $todayBookings = Booking::with(['service', 'vehicle'])
            ->whereDate('preferred_date', $today)
            ->where('status', '!=', 'cancelled')
            ->orderBy('preferred_time')->orderBy('id')
            ->get()
            ->map(fn (Booking $b) => [
                'id' => $b->id,
                'time' => substr((string) $b->preferred_time, 0, 5),
                'customer_name' => $b->customer_name,
                'phone' => $b->phone,
                'service_ar' => $b->service?->name_ar ?? '',
                'service_en' => $b->service?->name_en ?: ($b->service?->name_ar ?? ''),
                'vehicle' => $b->vehicle_label,
                'status' => $b->status,
            ])->values();

        // الموظف اللي مالوش الحجوزات ميشوفش أسماء العملاء وتليفوناتهم
        $bookings = Permissions::has($request->user(), 'bookings');
        $isAdmin = $request->user()->role === 'admin';

        return response()->json([
            'today' => $today->toDateString(),
            'pending_bookings' => ! $bookings ? 0 : Booking::where('status', 'pending')->count(),
            'today_bookings' => $bookings ? $todayBookings : [],
            'tomorrow_bookings' => ! $bookings ? 0 : Booking::whereDate('preferred_date', $today->copy()->addDay())
                ->where('status', '!=', 'cancelled')->count(),
            // نفس تعريف صفحة الإحصائيات: أي أمر لسه ماتسلّمش ومش ملغي
            'open_work_orders' => WorkOrder::whereNotIn('status', [WorkOrder::STATUS_DELIVERED, WorkOrder::STATUS_CANCELLED])->count(),
            'setup' => $isAdmin ? $this->setup($request) : null,
        ]);
    }

    /** الحاجات اللي ناقصة عشان الموقع يبان كامل للعملاء، بالترتيب اللي المفروض تتعمل بيه. */
    private function setup(Request $request): array
    {
        // نفس اختيار site-info: أول موقع ظاهر
        $location = Location::where('is_active', true)
            ->orderBy('sort_order')->orderByDesc('created_at')->first();
        $hasWhatsapp = $location && (trim((string) $location->whatsapp) !== '' || trim((string) $location->mobile) !== '');

        $photos = GalleryItem::where('is_active', true)->where('kind', 'photo')->count();

        return [
            ['key' => 'recovery', 'done' => RecoveryCode::where('user_id', $request->user()->id)->exists()],
            ['key' => 'notify', 'done' => app(TelegramNotifier::class)->isReady()
                || ((string) config('services.callmebot.apikey', '') !== '' && (string) config('services.callmebot.phone', '') !== '')],
            ['key' => 'whatsapp', 'done' => (bool) $hasWhatsapp],
            ['key' => 'prices', 'done' => $this->pricesReviewed()],
            ['key' => 'gallery', 'done' => $photos >= self::GALLERY_TARGET, 'count' => $photos, 'target' => self::GALLERY_TARGET],
            ['key' => 'spotlight', 'done' => ! empty(SiteContent::getSolo()->images['spotlight'])],
        ];
    }

    /**
     * مفيش علامة "اتراجعت" محفوظة، فبنعتبر الأسعار اتراجعت لو أي خدمة اتعدّلت
     * أو اتضافت بعد التجهيز الأول. الخدمات اللي جاية مع التجهيز بتتعمل كلها في نفس اللحظة.
     */
    private function pricesReviewed(): bool
    {
        $first = Service::min('created_at');
        if ($first === null) {
            return false;
        }

        return Service::whereColumn('updated_at', '>', 'created_at')->exists()
            || Service::where('created_at', '>', Carbon::parse($first)->addMinute())->exists();
    }
}
