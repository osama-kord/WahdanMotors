<?php

use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AvailabilityController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\GalleryController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\ServiceController;
use App\Http\Controllers\Api\SiteContentController;
use App\Http\Controllers\Api\SiteInfoController;
use App\Http\Controllers\Api\WhatsAppController;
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
        Route::get('admin/bookings/{booking}/', [BookingController::class, 'show']);
        Route::patch('admin/bookings/{booking}/', [BookingController::class, 'update']);

        Route::get('admin/customers/', [CustomerController::class, 'index']);
        Route::post('admin/customers/', [CustomerController::class, 'store']);
        Route::get('admin/customers/{customer}/', [CustomerController::class, 'show']);
        Route::patch('admin/customers/{customer}/', [CustomerController::class, 'update']);
        Route::delete('admin/customers/{customer}/', [CustomerController::class, 'destroy']);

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
