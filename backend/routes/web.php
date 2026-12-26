<?php

use App\Http\Controllers\Api\AccountingController;
use App\Http\Controllers\Api\AddonsController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\AvailabilityController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\CampaignsController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\GalleryController;
use App\Http\Controllers\Api\OfferController;
use App\Http\Controllers\Api\OverviewController;
use App\Http\Controllers\Api\BackupController;
use App\Http\Controllers\Api\SummaryController;
use App\Http\Controllers\Api\SystemController;
use App\Http\Controllers\Api\WorkOrderPhotoController;
use App\Http\Controllers\Api\NotificationsController;
use App\Http\Controllers\Api\InspectionController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LocationController;
use App\Http\Controllers\Api\PartController;
use App\Http\Controllers\Api\QuotationController;
use App\Http\Controllers\Api\ServiceController;
use App\Http\Controllers\Api\SiteContentController;
use App\Http\Controllers\Api\SiteImageController;
use App\Http\Controllers\Api\SiteInfoController;
use App\Http\Controllers\Api\StatsController;
use App\Http\Controllers\Api\TechnicianController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VehicleController;
use App\Http\Controllers\Api\WarrantyController;
use App\Http\Controllers\Api\WhatsAppController;
use App\Http\Controllers\Api\WorkOrderController;
use App\Http\Controllers\Api\WorkshopSettingsController;
use App\Http\Controllers\SpaController;
use Illuminate\Support\Facades\Route;

Route::prefix('api')->group(function () {
    Route::get('health/', function () {
        return response()->json(['status' => 'ok', 'project' => 'WahdanMotors']);
    });

    // ── Public ──────────────────────────────────────────────
    Route::get('services/', [ServiceController::class, 'index']);
    Route::get('gallery/', [GalleryController::class, 'index']);
    Route::get('offers/', [OfferController::class, 'index']);
    Route::get('locations/', [LocationController::class, 'index']);
    Route::post('bookings/', [BookingController::class, 'store'])->middleware('throttle:public-booking');
    Route::get('site-info/', [SiteInfoController::class, 'show']);
    Route::get('availability/', [AvailabilityController::class, 'show']);
    Route::get('availability/next/', [AvailabilityController::class, 'next']);
    Route::get('invoices/{token}/', [InvoiceController::class, 'publicShow']);
    Route::get('quotations/{token}/', [QuotationController::class, 'publicShow']);
    Route::post('quotations/{token}/decide/', [QuotationController::class, 'publicDecide'])->middleware('throttle:30,1');
    Route::get('inspections/{token}/', [InspectionController::class, 'publicShow']);

    // ── Auth ────────────────────────────────────────────────
    Route::get('auth/csrf/', [AuthController::class, 'csrf']);
    Route::post('auth/login/', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::post('auth/logout/', [AuthController::class, 'logout']);
    Route::post('auth/register/', [AuthController::class, 'register']);
    Route::post('auth/find-account/', [AuthController::class, 'findAccount'])->middleware('throttle:find-account');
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

    });

    // ── لوحة التحكم: مين يوصل لإيه متحدد في App\Support\Permissions (واللي مش مذكور هناك للمدير بس) ──
    Route::middleware('permission')->group(function () {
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
        Route::get('admin/work-orders/{workOrder}/photos/', [WorkOrderPhotoController::class, 'index']);
        Route::post('admin/work-orders/{workOrder}/photos/', [WorkOrderPhotoController::class, 'store']);
        Route::patch('admin/work-orders/{workOrder}/photos/{photo}/', [WorkOrderPhotoController::class, 'update']);
        Route::delete('admin/work-orders/{workOrder}/photos/{photo}/', [WorkOrderPhotoController::class, 'destroy']);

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
        Route::get('admin/overview/', [OverviewController::class, 'show']);
        Route::get('admin/workshop/stats/', [StatsController::class, 'show']);

        Route::get('admin/reminders/', [CustomerController::class, 'reminders']);
        Route::post('admin/send-whatsapp/', [WhatsAppController::class, 'send']);
        Route::post('admin/test-whatsapp/', [WhatsAppController::class, 'test']);

        // ── الإضافات (المقايسات، الفحص، الفنيين، الحسابات، الضمان) ──
        Route::get('admin/quotations/', [QuotationController::class, 'index']);
        Route::post('admin/quotations/', [QuotationController::class, 'store']);
        Route::get('admin/quotations/{quotation}/', [QuotationController::class, 'show']);
        Route::patch('admin/quotations/{quotation}/', [QuotationController::class, 'update']);
        Route::delete('admin/quotations/{quotation}/', [QuotationController::class, 'destroy']);
        Route::get('admin/quotations/{quotation}/lines/', [QuotationController::class, 'linesIndex']);
        Route::post('admin/quotations/{quotation}/lines/', [QuotationController::class, 'linesStore']);
        Route::get('admin/quotations/{quotation}/lines/{line}/', [QuotationController::class, 'lineShow']);
        Route::patch('admin/quotations/{quotation}/lines/{line}/', [QuotationController::class, 'lineUpdate']);
        Route::delete('admin/quotations/{quotation}/lines/{line}/', [QuotationController::class, 'lineDestroy']);
        Route::post('admin/quotations/{quotation}/lines/{line}/decision/', [QuotationController::class, 'decision']);
        Route::post('admin/quotations/{quotation}/send/', [QuotationController::class, 'send']);
        Route::post('admin/quotations/{quotation}/revise/', [QuotationController::class, 'revise']);
        Route::post('admin/quotations/{quotation}/apply/', [QuotationController::class, 'apply']);

        Route::get('admin/inspection-templates/', [InspectionController::class, 'templatesIndex']);
        Route::post('admin/inspection-templates/', [InspectionController::class, 'templatesStore']);
        Route::post('admin/inspection-templates/seed-defaults/', [InspectionController::class, 'templatesSeed']);
        Route::get('admin/inspection-templates/{template}/', [InspectionController::class, 'templateShow']);
        Route::patch('admin/inspection-templates/{template}/', [InspectionController::class, 'templateUpdate']);
        Route::delete('admin/inspection-templates/{template}/', [InspectionController::class, 'templateDestroy']);
        Route::post('admin/inspection-templates/{template}/items/', [InspectionController::class, 'templateItemStore']);
        Route::patch('admin/inspection-templates/{template}/items/{item}/', [InspectionController::class, 'templateItemUpdate']);
        Route::delete('admin/inspection-templates/{template}/items/{item}/', [InspectionController::class, 'templateItemDestroy']);
        Route::get('admin/inspections/', [InspectionController::class, 'index']);
        Route::post('admin/inspections/', [InspectionController::class, 'store']);
        Route::get('admin/inspections/{inspection}/', [InspectionController::class, 'show']);
        Route::patch('admin/inspections/{inspection}/', [InspectionController::class, 'update']);
        Route::delete('admin/inspections/{inspection}/', [InspectionController::class, 'destroy']);
        Route::post('admin/inspections/{inspection}/items/', [InspectionController::class, 'itemStore']);
        Route::patch('admin/inspections/{inspection}/items/{item}/', [InspectionController::class, 'itemUpdate']);
        Route::delete('admin/inspections/{inspection}/items/{item}/', [InspectionController::class, 'itemDestroy']);
        Route::post('admin/inspections/{inspection}/photos/', [InspectionController::class, 'photoStore']);
        Route::delete('admin/inspections/{inspection}/photos/{photo}/', [InspectionController::class, 'photoDestroy']);
        Route::post('admin/inspections/{inspection}/complete/', [InspectionController::class, 'complete']);
        Route::post('admin/inspections/{inspection}/reopen/', [InspectionController::class, 'reopen']);
        Route::post('admin/inspections/{inspection}/share/', [InspectionController::class, 'share']);

        Route::get('admin/technicians/', [TechnicianController::class, 'index']);
        Route::post('admin/technicians/', [TechnicianController::class, 'store']);
        Route::get('admin/technicians/productivity/', [TechnicianController::class, 'productivity']);
        Route::get('admin/technicians/{technician}/', [TechnicianController::class, 'show']);
        Route::patch('admin/technicians/{technician}/', [TechnicianController::class, 'update']);
        Route::delete('admin/technicians/{technician}/', [TechnicianController::class, 'destroy']);
        Route::get('admin/tasks/', [TechnicianController::class, 'tasksIndex']);
        Route::get('admin/tasks/{task}/', [TechnicianController::class, 'taskShow']);
        Route::patch('admin/tasks/{task}/', [TechnicianController::class, 'taskUpdate']);
        Route::delete('admin/tasks/{task}/', [TechnicianController::class, 'taskDestroy']);
        Route::post('admin/tasks/{task}/status/', [TechnicianController::class, 'taskStatus']);
        Route::post('admin/work-orders/{workOrder}/tasks/', [TechnicianController::class, 'taskStore']);
        Route::get('admin/work-orders/{workOrder}/quality/', [TechnicianController::class, 'qualityIndex']);
        Route::post('admin/work-orders/{workOrder}/quality/', [TechnicianController::class, 'qualityStore']);

        Route::get('admin/expense-categories/', [AccountingController::class, 'categoriesIndex']);
        Route::post('admin/expense-categories/', [AccountingController::class, 'categoriesStore']);
        Route::get('admin/expenses/', [AccountingController::class, 'expensesIndex']);
        Route::post('admin/expenses/', [AccountingController::class, 'expensesStore']);
        Route::get('admin/work-orders/{workOrder}/profit/', [AccountingController::class, 'workOrderProfit']);

        Route::get('admin/warranties/', [WarrantyController::class, 'index']);
        Route::get('admin/warranties/{warranty}/', [WarrantyController::class, 'show']);
        Route::patch('admin/warranties/{warranty}/', [WarrantyController::class, 'update']);
        Route::get('admin/warranty-claims/', [WarrantyController::class, 'claimsIndex']);
        Route::post('admin/warranty-claims/{claim}/decide/', [WarrantyController::class, 'decide']);
        Route::get('admin/work-orders/{workOrder}/warranty/', [WarrantyController::class, 'workOrderWarranty']);
        Route::post('admin/work-orders/{workOrder}/link-origin/', [WarrantyController::class, 'linkOrigin']);
        Route::post('admin/work-orders/{workOrder}/warranty-claims/', [WarrantyController::class, 'claimStore']);

        Route::get('admin/users/', [UserController::class, 'index']);
        Route::post('admin/users/', [UserController::class, 'store']);
        Route::patch('admin/users/{user}/', [UserController::class, 'update']);
        Route::delete('admin/users/{user}/', [UserController::class, 'destroy']);

        // الحذف النهائي للأدمن بس: الحجوزات الوهمية وأوامر الشغل الفاضية اللي اتعملت بالغلط
        Route::delete('admin/bookings/{booking}/', [BookingController::class, 'destroy']);
        Route::delete('admin/work-orders/{workOrder}/', [WorkOrderController::class, 'destroy']);
        Route::get('admin/workshop/summary/', [SummaryController::class, 'show']);

        Route::get('admin/notifications/', [NotificationsController::class, 'show']);
        Route::put('admin/notifications/telegram-token/', [NotificationsController::class, 'setToken']);
        Route::post('admin/notifications/telegram-link/', [NotificationsController::class, 'startLink']);
        Route::post('admin/notifications/telegram-link/check/', [NotificationsController::class, 'checkLink']);
        Route::delete('admin/notifications/telegram-chats/{chatId}/', [NotificationsController::class, 'removeChat']);
        Route::post('admin/notifications/test/', [NotificationsController::class, 'test']);

        Route::get('admin/backups/', [BackupController::class, 'index']);
        Route::post('admin/backups/', [BackupController::class, 'store']);
        Route::get('admin/backups/download/', [BackupController::class, 'download']);

        Route::get('admin/system/migrations/', [SystemController::class, 'migrations']);
        Route::post('admin/system/migrate/', [SystemController::class, 'migrate']);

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

        Route::get('admin/offers/', [OfferController::class, 'adminIndex']);
        Route::post('admin/offers/', [OfferController::class, 'store']);
        Route::patch('admin/offers/{offer}/', [OfferController::class, 'update']);
        Route::delete('admin/offers/{offer}/', [OfferController::class, 'destroy']);

        Route::get('admin/locations/', [LocationController::class, 'adminIndex']);
        Route::post('admin/locations/', [LocationController::class, 'store']);
        Route::get('admin/locations/{location}/', [LocationController::class, 'show']);
        Route::patch('admin/locations/{location}/', [LocationController::class, 'update']);
        Route::delete('admin/locations/{location}/', [LocationController::class, 'destroy']);

        Route::get('admin/site-content/', [SiteContentController::class, 'show']);
        Route::patch('admin/site-content/', [SiteContentController::class, 'update']);
        Route::post('admin/site-content/oil-image/', [SiteContentController::class, 'uploadOilImage']);
        Route::post('admin/site-images/{slot}/', [SiteImageController::class, 'store']);
        Route::delete('admin/site-images/{slot}/', [SiteImageController::class, 'reset']);
        Route::post('admin/site-images/{slot}/hide/', [SiteImageController::class, 'hide']);
        Route::get('admin/audit-log/', [AuditLogController::class, 'index']);
        Route::get('admin/workshop/settings/', [WorkshopSettingsController::class, 'show']);
        Route::patch('admin/workshop/settings/', [WorkshopSettingsController::class, 'update']);
        Route::patch('admin/addons/', [AddonsController::class, 'update']);
        Route::get('admin/campaigns/', [CampaignsController::class, 'index']);

        Route::get('admin/expense-categories/{category}/', [AccountingController::class, 'categoryShow']);
        Route::patch('admin/expense-categories/{category}/', [AccountingController::class, 'categoryUpdate']);
        Route::delete('admin/expense-categories/{category}/', [AccountingController::class, 'categoryDestroy']);
        Route::get('admin/expenses/{expense}/', [AccountingController::class, 'expenseShow']);
        Route::patch('admin/expenses/{expense}/', [AccountingController::class, 'expenseUpdate']);
        Route::delete('admin/expenses/{expense}/', [AccountingController::class, 'expenseDestroy']);
        Route::get('admin/suppliers/', [AccountingController::class, 'suppliersIndex']);
        Route::post('admin/suppliers/', [AccountingController::class, 'suppliersStore']);
        Route::get('admin/suppliers/{supplier}/', [AccountingController::class, 'supplierShow']);
        Route::patch('admin/suppliers/{supplier}/', [AccountingController::class, 'supplierUpdate']);
        Route::delete('admin/suppliers/{supplier}/', [AccountingController::class, 'supplierDestroy']);
        Route::get('admin/purchases/', [AccountingController::class, 'purchasesIndex']);
        Route::post('admin/purchases/', [AccountingController::class, 'purchasesStore']);
        Route::get('admin/purchases/{purchase}/', [AccountingController::class, 'purchaseShow']);
        Route::patch('admin/purchases/{purchase}/', [AccountingController::class, 'purchaseUpdate']);
        Route::delete('admin/purchases/{purchase}/', [AccountingController::class, 'purchaseDestroy']);
        Route::post('admin/purchases/{purchase}/receive/', [AccountingController::class, 'purchaseReceive']);
        Route::post('admin/purchases/{purchase}/cancel/', [AccountingController::class, 'purchaseCancel']);
        Route::post('admin/purchases/{purchase}/pay/', [AccountingController::class, 'purchasePay']);
        Route::post('admin/purchases/{purchase}/return/', [AccountingController::class, 'purchaseReturn']);
        Route::get('admin/accounting/report/', [AccountingController::class, 'report']);
        Route::get('admin/accounting/work-orders/', [AccountingController::class, 'workOrderProfits']);
    });
});

// ── SPA: الواجهة المبنية + SEO من السيرفر ───────────────
Route::get('robots.txt', [SpaController::class, 'robots']);
Route::get('sitemap.xml', [SpaController::class, 'sitemap']);
Route::get('/', [SpaController::class, 'serve']);
Route::get('{any}', [SpaController::class, 'serve'])->where('any', '^(?!api/).*$');
