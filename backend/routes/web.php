<?php

use App\Http\Controllers\Api\AddonsController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AvailabilityController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\CampaignsController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\GalleryController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\PartController;
use App\Http\Controllers\Api\ServiceController;
use App\Http\Controllers\Api\SiteContentController;
use App\Http\Controllers\Api\SiteInfoController;
use App\Http\Controllers\Api\StatsController;
use App\Http\Controllers\Api\VehicleController;
use App\Http\Controllers\Api\WhatsAppController;
use App\Http\Controllers\Api\WorkOrderController;
use App\Http\Controllers\Api\WorkshopSettingsController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('health/', function () {
        return response()->json(['status' => 'ok', 'project' => 'WahdanMotors']);
    });

    // ── Public ──────────────────────────────────────────────
    Route::get('services/', [ServiceController::class, 'index']);
    Route::get('gallery/', [GalleryController::class, 'index']);
    Route::get('locations/', [LocationController::class, 'index']);
    Route::post('bookings/', [BookingController::class, 'store']);
    Route::get('site-info/', [SiteInfoController::class, 'show']);
    Route::get('availability/', [AvailabilityController::class, 'show']);
    Route::get('invoices/{token}/', [InvoiceController::class, 'publicShow']);

    // ── Auth ────────────────────────────────────────────────
    Route::get('auth/csrf/', [AuthController::class, 'csrf']);
    Route::post('auth/login/', [AuthController::class, 'login']);
    Route::post('auth/logout/', [AuthController::class, 'logout']);
    Route::post('auth/register/', [AuthController::class, 'register']);
    Route::post('auth/forgot-password/', [AuthController::class, 'forgotPassword'])->middleware('throttle:forgot-password');
    Route::post('auth/verify-reset-code/', [AuthController::class, 'verifyResetCode'])->middleware('throttle:verify-reset-code');
    Route::post('auth/reset-password/', [AuthController::class, 'resetPassword'])->middleware('throttle:reset-password');
    Route::post('auth/recovery/reset/', [AuthController::class, 'recoveryReset']);
    Route::get('auth/me/', [AuthController::class, 'me']);

    // ── Staff (any logged-in user) ──────────────────────────
    Route::middleware('staff')->group(function () {
        Route::get('auth/account/', [AuthController::class, 'account']);
        Route::post('auth/account/', [AuthController::class, 'account']);
        Route::get('auth/recovery/', [AuthController::class, 'recoveryStatus']);
        Route::post('auth/recovery/issue/', [AuthController::class, 'recoveryIssue']);

        Route::get('favorites/', [FavoriteController::class, 'index']);
        Route::post('favorites/', [FavoriteController::class, 'store']);
        Route::get('favorites/{favorite}/', [FavoriteController::class, 'show']);
        Route::patch('favorites/{favorite}/', [FavoriteController::class, 'update']);
        Route::delete('favorites/{favorite}/', [FavoriteController::class, 'destroy']);

        Route::get('admin/bookings/', [BookingController::class, 'adminIndex']);
        Route::get('admin/bookings/sources/', [BookingController::class, 'sources']);
        Route::get('admin/bookings/{booking}/', [BookingController::class, 'show']);
        Route::patch('admin/bookings/{booking}/', [BookingController::class, 'update']);
        Route::post('admin/bookings/{booking}/convert/', [BookingController::class, 'convert']);

        Route::get('admin/customers/', [CustomerController::class, 'index']);
        Route::post('admin/customers/', [CustomerController::class, 'store']);
        Route::get('admin/customers/{customer}/history/', [CustomerController::class, 'history']);
        Route::get('admin/customers/{customer}/', [CustomerController::class, 'show']);
        Route::patch('admin/customers/{customer}/', [CustomerController::class, 'update']);
        Route::delete('admin/customers/{customer}/', [CustomerController::class, 'destroy']);

        Route::get('admin/vehicles/', [VehicleController::class, 'index']);
        Route::post('admin/vehicles/', [VehicleController::class, 'store']);
        Route::get('admin/vehicles/{vehicle}/history/', [VehicleController::class, 'history']);
        Route::get('admin/vehicles/{vehicle}/', [VehicleController::class, 'show']);
        Route::patch('admin/vehicles/{vehicle}/', [VehicleController::class, 'update']);
        Route::delete('admin/vehicles/{vehicle}/', [VehicleController::class, 'destroy']);

        Route::get('admin/parts/', [PartController::class, 'index']);
        Route::post('admin/parts/', [PartController::class, 'store']);
        Route::get('admin/parts/{part}/', [PartController::class, 'show']);
        Route::patch('admin/parts/{part}/', [PartController::class, 'update']);
        Route::delete('admin/parts/{part}/', [PartController::class, 'destroy']);
        Route::post('admin/parts/{part}/adjust/', [PartController::class, 'adjust']);
        Route::get('admin/parts/{part}/movements/', [PartController::class, 'movements']);

        Route::get('admin/work-orders/', [WorkOrderController::class, 'index']);
        Route::post('admin/work-orders/', [WorkOrderController::class, 'store']);
        Route::get('admin/work-orders/{workOrder}/', [WorkOrderController::class, 'show']);
        Route::patch('admin/work-orders/{workOrder}/', [WorkOrderController::class, 'update']);
        Route::get('admin/work-orders/{workOrder}/items/', [WorkOrderController::class, 'itemsIndex']);
        Route::post('admin/work-orders/{workOrder}/items/', [WorkOrderController::class, 'itemsStore']);
        Route::delete('admin/work-orders/{workOrder}/items/{item}/', [WorkOrderController::class, 'itemDestroy']);
        Route::get('admin/work-orders/{workOrder}/parts/', [WorkOrderController::class, 'partsIndex']);
        Route::post('admin/work-orders/{workOrder}/parts/', [WorkOrderController::class, 'partsStore']);
        Route::delete('admin/work-orders/{workOrder}/parts/{usageId}/', [WorkOrderController::class, 'partDestroy']);
        Route::post('admin/work-orders/{workOrder}/invoice/', [WorkOrderController::class, 'invoiceStore']);

        Route::get('admin/invoices/', [InvoiceController::class, 'index']);
        Route::post('admin/invoices/', [InvoiceController::class, 'store']);
        Route::get('admin/invoices/{invoice}/', [InvoiceController::class, 'show']);
        Route::patch('admin/invoices/{invoice}/', [InvoiceController::class, 'update']);
        Route::get('admin/invoices/{invoice}/lines/', [InvoiceController::class, 'linesIndex']);
        Route::post('admin/invoices/{invoice}/lines/', [InvoiceController::class, 'linesStore']);
        Route::delete('admin/invoices/{invoice}/lines/{line}/', [InvoiceController::class, 'lineDestroy']);
        Route::post('admin/invoices/{invoice}/pay/', [InvoiceController::class, 'pay']);
        Route::post('admin/invoices/{invoice}/payments/{paymentId}/reverse/', [InvoiceController::class, 'reversePayment']);

        Route::get('admin/addons/', [AddonsController::class, 'index']);
        Route::get('admin/workshop/stats/', [StatsController::class, 'show']);

        Route::get('admin/reminders/', [CustomerController::class, 'reminders']);
        Route::post('admin/send-whatsapp/', [WhatsAppController::class, 'send']);
        Route::post('admin/test-whatsapp/', [WhatsAppController::class, 'test']);
    });

    // ── Admin only (superuser equivalent) ───────────────────
    Route::middleware('admin')->group(function () {
        Route::get('admin/services/', [ServiceController::class, 'adminIndex']);
        Route::post('admin/services/', [ServiceController::class, 'store']);
        Route::get('admin/services/{service}/', [ServiceController::class, 'show']);
        Route::patch('admin/services/{service}/', [ServiceController::class, 'update']);
        Route::delete('admin/services/{service}/', [ServiceController::class, 'destroy']);

        Route::get('admin/gallery/', [GalleryController::class, 'adminIndex']);
        Route::post('admin/gallery/', [GalleryController::class, 'store']);
        Route::get('admin/gallery/{gallery}/', [GalleryController::class, 'show']);
        Route::patch('admin/gallery/{gallery}/', [GalleryController::class, 'update']);
        Route::delete('admin/gallery/{gallery}/', [GalleryController::class, 'destroy']);

        Route::get('admin/locations/', [LocationController::class, 'adminIndex']);
        Route::post('admin/locations/', [LocationController::class, 'store']);
        Route::get('admin/locations/{location}/', [LocationController::class, 'show']);
        Route::patch('admin/locations/{location}/', [LocationController::class, 'update']);
        Route::delete('admin/locations/{location}/', [LocationController::class, 'destroy']);

        Route::get('admin/site-content/', [SiteContentController::class, 'show']);
        Route::patch('admin/site-content/', [SiteContentController::class, 'update']);
        Route::get('admin/audit-log/', [AuditLogController::class, 'index']);
        Route::get('admin/workshop/settings/', [WorkshopSettingsController::class, 'show']);
        Route::patch('admin/workshop/settings/', [WorkshopSettingsController::class, 'update']);
        Route::patch('admin/addons/', [AddonsController::class, 'update']);
        Route::get('admin/campaigns/', [CampaignsController::class, 'index']);
    });
});

// ── SPA: serve the built frontend from the same place ───────
$spaIndex = function () {
    foreach ([public_path('index.html'), base_path('../frontend/dist/index.html')] as $candidate) {
        if (is_file($candidate)) {
            return response()->file($candidate);
        }
    }

    return view('welcome');
};

Route::get('/', $spaIndex);

Route::get('assets/{file}', function (string $file) {
    $file = basename($file);

    $mimeTypes = [
        'js' => 'text/javascript; charset=utf-8',
        'css' => 'text/css; charset=utf-8',
        'jpg' => 'image/jpeg',
        'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'svg' => 'image/svg+xml',
        'webp' => 'image/webp',
        'woff' => 'font/woff',
        'woff2' => 'font/woff2',
    ];
    $mime = $mimeTypes[pathinfo($file, PATHINFO_EXTENSION)] ?? null;

    foreach ([public_path('assets/'.$file), base_path('../frontend/dist/assets/'.$file)] as $candidate) {
        if (is_file($candidate)) {
            $response = response()->file($candidate);
            if ($mime) {
                $response->headers->set('Content-Type', $mime);
            }

            return $response;
        }
    }

    abort(404);
});

Route::get('{any}', function (string $any) use ($spaIndex) {
    if (preg_match('/\.(js|css|png|jpe?g|svg|ico|woff2?|webp|map)$/i', $any)) {
        abort(404);
    }

    return $spaIndex();
})->where('any', '^(?!api/).*$');
