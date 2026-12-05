from django.conf import settings
from workshop.addons import AddonsView
from django.conf.urls.static import static
from django.contrib import admin
import mimetypes

from django.http import FileResponse, HttpResponse, JsonResponse
from django.urls import re_path, path
import json

from bookings.campaigns import AdminCampaignsView
from bookings.views import (AdminBookingConvertView, AdminBookingListView, AdminBookingSourcesView,
                            AdminBookingUpdateView, BookingCreateView)
from customers.views import CustomerDetailView, CustomerListCreateView, UpcomingMaintenanceView
from locations.views import LocationDetailView, LocationListView, LocationListCreateView
from reminders.views import SendWhatsAppView
from audit.views import AuditLogListView
from workshop.inspections import (InspectionCompleteView, InspectionDetailView,
                                  InspectionItemCreateView, InspectionItemDetailView,
                                  InspectionListCreateView, InspectionPhotoCreateView,
                                  InspectionPhotoDetailView, InspectionReopenView,
                                  InspectionShareView, PublicInspectionView, TemplateDetailView,
                                  TemplateItemCreateView, TemplateItemDetailView,
                                  TemplateListCreateView, TemplateSeedView)
from workshop.quotations import (PublicQuotationDecideView, PublicQuotationView, QuotationApplyView,
                                 QuotationDetailView, QuotationLineDecisionView,
                                 QuotationLineDetailView, QuotationLineListCreateView,
                                 QuotationListCreateView, QuotationReviseView, QuotationSendView)
from workshop.accounting import (ExpenseCategoryDetailView, ExpenseCategoryListCreateView, ExpenseDetailView,
                                 ExpenseListCreateView, FinancialReportView, PurchaseCancelView,
                                 PurchaseDetailView, PurchaseListCreateView, PurchasePayView,
                                 PurchaseReceiveView, PurchaseReturnView, SupplierDetailView,
                                 SupplierListCreateView, WorkOrderProfitListView, WorkOrderProfitView)
from workshop.warranty import (ClaimCreateView, ClaimDecideView, ClaimListView, LinkOriginView, WarrantyDetailView,
                               WarrantyListView, WorkOrderWarrantyView)
from workshop.technicians import (ProductivityView, QualityReviewView, TaskDetailView, TaskListView,
                                  TaskStatusView, TechnicianDetailView, TechnicianListCreateView,
                                  WorkOrderTaskCreateView)
from workshop.views import (AvailabilityView, CustomerHistoryView, InvoiceDetailView, InvoiceLineDetailView,
                           InvoiceLineListCreateView, InvoiceListCreateView, InvoicePayView, InvoicePaymentReverseView,
                           PartAdjustView, PartDetailView, PartListCreateView, PartMovementsView,
                           VehicleDetailView, VehicleHistoryView, VehicleListCreateView,
                           WorkOrderDetailView, WorkOrderInvoiceView, WorkOrderItemDetailView,
                           WorkOrderItemListCreateView, WorkOrderListCreateView,
                           PublicInvoiceView, WorkOrderPartDetailView, WorkOrderPartListCreateView,
                           WorkshopSettingsView, WorkshopStatsView, SiteInfoView)
from services.views import GalleryItemDetailView, GalleryItemListCreateView, GalleryListView, ServiceDetailView, ServiceListCreateView, ServiceListView

from sitecontent.views import SiteContentAdminView

from recovery import views as recovery_views

from . import auth_views


def health(request):
    return JsonResponse({'status': 'ok', 'project': 'WahdanMotors'})


urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('api/health/', health),
    path('api/services/', ServiceListView.as_view()),
    path('api/gallery/', GalleryListView.as_view()),
    path('api/admin/services/', ServiceListCreateView.as_view()),
    path('api/admin/services/<int:pk>/', ServiceDetailView.as_view()),
    path('api/admin/gallery/', GalleryItemListCreateView.as_view()),
    path('api/admin/gallery/<int:pk>/', GalleryItemDetailView.as_view()),
    path('api/admin/site-content/', SiteContentAdminView.as_view()),
    path('api/site-info/', SiteInfoView.as_view()),
    path('api/locations/', LocationListView.as_view()),
    path('api/admin/locations/', LocationListCreateView.as_view()),
    path('api/admin/locations/<int:pk>/', LocationDetailView.as_view()),
    path('api/bookings/', BookingCreateView.as_view()),
    path('api/admin/bookings/', AdminBookingListView.as_view()),
    path('api/admin/bookings/sources/', AdminBookingSourcesView.as_view()),
    path('api/admin/campaigns/', AdminCampaignsView.as_view()),
    path('api/admin/bookings/<int:pk>/', AdminBookingUpdateView.as_view()),
    path('api/admin/bookings/<int:pk>/convert/', AdminBookingConvertView.as_view()),
    path('api/admin/customers/', CustomerListCreateView.as_view()),
    path('api/admin/customers/<int:pk>/', CustomerDetailView.as_view()),
    path('api/admin/customers/<int:pk>/history/', CustomerHistoryView.as_view()),
    path('api/admin/reminders/', UpcomingMaintenanceView.as_view()),
    path('api/admin/send-whatsapp/', SendWhatsAppView.as_view()),
    path('api/availability/', AvailabilityView.as_view()),
    path('api/invoices/<str:token>/', PublicInvoiceView.as_view()),
    path('api/admin/audit-log/', AuditLogListView.as_view()),
    path('api/admin/vehicles/', VehicleListCreateView.as_view()),
    path('api/admin/vehicles/<int:pk>/', VehicleDetailView.as_view()),
    path('api/admin/vehicles/<int:pk>/history/', VehicleHistoryView.as_view()),
    path('api/admin/parts/', PartListCreateView.as_view()),
    path('api/admin/parts/<int:pk>/', PartDetailView.as_view()),
    path('api/admin/parts/<int:pk>/adjust/', PartAdjustView.as_view()),
    path('api/admin/parts/<int:pk>/movements/', PartMovementsView.as_view()),
    path('api/admin/work-orders/', WorkOrderListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/', WorkOrderDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/items/', WorkOrderItemListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/items/<int:item_id>/', WorkOrderItemDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/parts/', WorkOrderPartListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/parts/<int:usage_id>/', WorkOrderPartDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/invoice/', WorkOrderInvoiceView.as_view()),
    path('api/admin/expense-categories/', ExpenseCategoryListCreateView.as_view()),
    path('api/admin/expense-categories/<int:pk>/', ExpenseCategoryDetailView.as_view()),
    path('api/admin/expenses/', ExpenseListCreateView.as_view()),
    path('api/admin/expenses/<int:pk>/', ExpenseDetailView.as_view()),
    path('api/admin/suppliers/', SupplierListCreateView.as_view()),
    path('api/admin/suppliers/<int:pk>/', SupplierDetailView.as_view()),
    path('api/admin/purchases/', PurchaseListCreateView.as_view()),
    path('api/admin/purchases/<int:pk>/', PurchaseDetailView.as_view()),
    path('api/admin/purchases/<int:pk>/receive/', PurchaseReceiveView.as_view()),
    path('api/admin/purchases/<int:pk>/cancel/', PurchaseCancelView.as_view()),
    path('api/admin/purchases/<int:pk>/pay/', PurchasePayView.as_view()),
    path('api/admin/purchases/<int:pk>/return/', PurchaseReturnView.as_view()),
    path('api/admin/accounting/report/', FinancialReportView.as_view()),
    path('api/admin/accounting/work-orders/', WorkOrderProfitListView.as_view()),
    path('api/admin/work-orders/<int:pk>/profit/', WorkOrderProfitView.as_view()),
    path('api/admin/warranties/', WarrantyListView.as_view()),
    path('api/admin/warranties/<int:pk>/', WarrantyDetailView.as_view()),
    path('api/admin/warranty-claims/', ClaimListView.as_view()),
    path('api/admin/warranty-claims/<int:pk>/decide/', ClaimDecideView.as_view()),
    path('api/admin/work-orders/<int:pk>/warranty/', WorkOrderWarrantyView.as_view()),
    path('api/admin/work-orders/<int:pk>/link-origin/', LinkOriginView.as_view()),
    path('api/admin/work-orders/<int:pk>/warranty-claims/', ClaimCreateView.as_view()),
    path('api/admin/technicians/', TechnicianListCreateView.as_view()),
    path('api/admin/technicians/productivity/', ProductivityView.as_view()),
    path('api/admin/technicians/<int:pk>/', TechnicianDetailView.as_view()),
    path('api/admin/tasks/', TaskListView.as_view()),
    path('api/admin/tasks/<int:pk>/', TaskDetailView.as_view()),
    path('api/admin/tasks/<int:pk>/status/', TaskStatusView.as_view()),
    path('api/admin/work-orders/<int:pk>/tasks/', WorkOrderTaskCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/quality/', QualityReviewView.as_view()),
    path('api/admin/quotations/', QuotationListCreateView.as_view()),
    path('api/admin/quotations/<int:pk>/', QuotationDetailView.as_view()),
    path('api/admin/quotations/<int:pk>/lines/', QuotationLineListCreateView.as_view()),
    path('api/admin/quotations/<int:pk>/lines/<int:line_id>/', QuotationLineDetailView.as_view()),
    path('api/admin/quotations/<int:pk>/lines/<int:line_id>/decision/', QuotationLineDecisionView.as_view()),
    path('api/admin/quotations/<int:pk>/send/', QuotationSendView.as_view()),
    path('api/admin/quotations/<int:pk>/revise/', QuotationReviseView.as_view()),
    path('api/admin/quotations/<int:pk>/apply/', QuotationApplyView.as_view()),
    path('api/quotations/<str:token>/', PublicQuotationView.as_view()),
    path('api/quotations/<str:token>/decide/', PublicQuotationDecideView.as_view()),
    path('api/admin/inspection-templates/', TemplateListCreateView.as_view()),
    path('api/admin/inspection-templates/seed-defaults/', TemplateSeedView.as_view()),
    path('api/admin/inspection-templates/<int:pk>/', TemplateDetailView.as_view()),
    path('api/admin/inspection-templates/<int:pk>/items/', TemplateItemCreateView.as_view()),
    path('api/admin/inspection-templates/<int:pk>/items/<int:item_id>/', TemplateItemDetailView.as_view()),
    path('api/admin/inspections/', InspectionListCreateView.as_view()),
    path('api/admin/inspections/<int:pk>/', InspectionDetailView.as_view()),
    path('api/admin/inspections/<int:pk>/items/', InspectionItemCreateView.as_view()),
    path('api/admin/inspections/<int:pk>/items/<int:item_id>/', InspectionItemDetailView.as_view()),
    path('api/admin/inspections/<int:pk>/photos/', InspectionPhotoCreateView.as_view()),
    path('api/admin/inspections/<int:pk>/photos/<int:photo_id>/', InspectionPhotoDetailView.as_view()),
    path('api/admin/inspections/<int:pk>/complete/', InspectionCompleteView.as_view()),
    path('api/admin/inspections/<int:pk>/reopen/', InspectionReopenView.as_view()),
    path('api/admin/inspections/<int:pk>/share/', InspectionShareView.as_view()),
    path('api/inspections/<str:token>/', PublicInspectionView.as_view()),
    path('api/admin/invoices/', InvoiceListCreateView.as_view()),
    path('api/admin/invoices/<int:pk>/', InvoiceDetailView.as_view()),
    path('api/admin/invoices/<int:pk>/lines/', InvoiceLineListCreateView.as_view()),
    path('api/admin/invoices/<int:pk>/lines/<int:line_id>/', InvoiceLineDetailView.as_view()),
    path('api/admin/invoices/<int:pk>/pay/', InvoicePayView.as_view()),
    path('api/admin/invoices/<int:pk>/payments/<int:payment_id>/reverse/', InvoicePaymentReverseView.as_view()),
    path('api/admin/workshop/stats/', WorkshopStatsView.as_view()),
    path('api/admin/workshop/settings/', WorkshopSettingsView.as_view()),
    path('api/admin/addons/', AddonsView.as_view()),
    path('api/auth/csrf/', auth_views.csrf),
    path('api/auth/login/', auth_views.login_view),
    path('api/auth/logout/', auth_views.logout_view),
    path('api/auth/me/', auth_views.me),
    path('api/auth/account/', auth_views.account_view),
    path('api/auth/recovery/', recovery_views.status_view),
    path('api/auth/recovery/issue/', recovery_views.issue_view),
    path('api/auth/recovery/reset/', recovery_views.reset_view),
    path('api/auth/register/', auth_views.register_view),
]

SPA_DIR = settings.BASE_DIR / 'spa'


def spa(request, *args, **kwargs):
    """يخدم ملفات الواجهة المبنية (JS/CSS/الصور) ثم يرجع index.html لأي مسار تاني."""
    index = SPA_DIR / 'index.html'
    if not index.exists():
        return JsonResponse({'detail': 'frontend not built'}, status=503)
    rel = request.path.lstrip('/')
    if rel:
        candidate = (SPA_DIR / rel).resolve()
        try:
            candidate.relative_to(SPA_DIR.resolve())
        except ValueError:
            candidate = None
        if candidate and candidate.is_file():
            content_type, _ = mimetypes.guess_type(str(candidate))
            return FileResponse(open(candidate, 'rb'), content_type=content_type or 'application/octet-stream')
    from sitecontent.seo import inject_head, is_known_route

    known = is_known_route(request.path)
    return HttpResponse(inject_head(index.read_bytes(), request, known), content_type='text/html',
                        status=200 if known else 404)


from sitecontent.seo import robots_txt, sitemap_xml

urlpatterns += [
    path('robots.txt', robots_txt),
    path('sitemap.xml', sitemap_xml),
]
urlpatterns += [re_path(r'^(?!api/|django-admin/|static/|media/).*$', spa)]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)