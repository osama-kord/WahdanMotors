from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
import mimetypes

from django.http import FileResponse, HttpResponse, JsonResponse
from django.urls import re_path, path
from django.views.decorators.http import require_POST
from django.views.decorators.csrf import csrf_exempt
import json

from bookings.views import (AdminBookingListView, AdminBookingSourcesView,
                            AdminBookingUpdateView, BookingCreateView)
from customers.views import CustomerDetailView, CustomerListCreateView, UpcomingMaintenanceView
from favorites.views import FavoriteDetailView, FavoriteListCreateView
from locations.views import LocationDetailView, LocationListView, LocationListCreateView
from reminders.views import SendWhatsAppView
from workshop.views import (AvailabilityView, CustomerHistoryView, InvoiceDetailView, InvoiceLineDetailView,
                           InvoiceLineListCreateView, InvoiceListCreateView, InvoicePayView,
                           PartAdjustView, PartDetailView, PartListCreateView,
                           VehicleDetailView, VehicleHistoryView, VehicleListCreateView,
                           WorkOrderDetailView, WorkOrderInvoiceView, WorkOrderItemDetailView,
                           WorkOrderItemListCreateView, WorkOrderListCreateView,
                           PublicInvoiceView, WorkOrderPartDetailView, WorkOrderPartListCreateView,
                           WorkshopSettingsView, WorkshopStatsView, SiteInfoView)
from services.views import GalleryItemDetailView, GalleryItemListCreateView, GalleryListView, ServiceDetailView, ServiceListCreateView, ServiceListView

from . import auth_views


def health(request):
    return JsonResponse({'status': 'ok', 'project': 'WahdanMotors'})


@csrf_exempt
@require_POST
def test_whatsapp(request):
    """Test endpoint — sends a WhatsApp test message to the owner."""
    from common.whatsapp import notify_owner
    ok = notify_owner('🧪 اختبار: وهدان موتورز — الإشعارات شغّالة!')
    return JsonResponse({'sent': ok})


urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('api/health/', health),
    path('api/services/', ServiceListView.as_view()),
    path('api/gallery/', GalleryListView.as_view()),
    path('api/admin/services/', ServiceListCreateView.as_view()),
    path('api/admin/services/<int:pk>/', ServiceDetailView.as_view()),
    path('api/admin/gallery/', GalleryItemListCreateView.as_view()),
    path('api/admin/gallery/<int:pk>/', GalleryItemDetailView.as_view()),
    path('api/site-info/', SiteInfoView.as_view()),
    path('api/locations/', LocationListView.as_view()),
    path('api/admin/locations/', LocationListCreateView.as_view()),
    path('api/admin/locations/<int:pk>/', LocationDetailView.as_view()),
    path('api/favorites/', FavoriteListCreateView.as_view()),
    path('api/favorites/<int:pk>/', FavoriteDetailView.as_view()),
    path('api/bookings/', BookingCreateView.as_view()),
    path('api/admin/bookings/', AdminBookingListView.as_view()),
    path('api/admin/bookings/sources/', AdminBookingSourcesView.as_view()),
    path('api/admin/bookings/<int:pk>/', AdminBookingUpdateView.as_view()),
    path('api/admin/customers/', CustomerListCreateView.as_view()),
    path('api/admin/customers/<int:pk>/', CustomerDetailView.as_view()),
    path('api/admin/customers/<int:pk>/history/', CustomerHistoryView.as_view()),
    path('api/admin/reminders/', UpcomingMaintenanceView.as_view()),
    path('api/admin/send-whatsapp/', SendWhatsAppView.as_view()),
    path('api/admin/test-whatsapp/', test_whatsapp),
    path('api/availability/', AvailabilityView.as_view()),
    path('api/invoices/<str:token>/', PublicInvoiceView.as_view()),
    path('api/admin/vehicles/', VehicleListCreateView.as_view()),
    path('api/admin/vehicles/<int:pk>/', VehicleDetailView.as_view()),
    path('api/admin/vehicles/<int:pk>/history/', VehicleHistoryView.as_view()),
    path('api/admin/parts/', PartListCreateView.as_view()),
    path('api/admin/parts/<int:pk>/', PartDetailView.as_view()),
    path('api/admin/parts/<int:pk>/adjust/', PartAdjustView.as_view()),
    path('api/admin/work-orders/', WorkOrderListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/', WorkOrderDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/items/', WorkOrderItemListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/items/<int:item_id>/', WorkOrderItemDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/parts/', WorkOrderPartListCreateView.as_view()),
    path('api/admin/work-orders/<int:pk>/parts/<int:usage_id>/', WorkOrderPartDetailView.as_view()),
    path('api/admin/work-orders/<int:pk>/invoice/', WorkOrderInvoiceView.as_view()),
    path('api/admin/invoices/', InvoiceListCreateView.as_view()),
    path('api/admin/invoices/<int:pk>/', InvoiceDetailView.as_view()),
    path('api/admin/invoices/<int:pk>/lines/', InvoiceLineListCreateView.as_view()),
    path('api/admin/invoices/<int:pk>/lines/<int:line_id>/', InvoiceLineDetailView.as_view()),
    path('api/admin/invoices/<int:pk>/pay/', InvoicePayView.as_view()),
    path('api/admin/workshop/stats/', WorkshopStatsView.as_view()),
    path('api/admin/workshop/settings/', WorkshopSettingsView.as_view()),
    path('api/auth/csrf/', auth_views.csrf),
    path('api/auth/login/', auth_views.login_view),
    path('api/auth/logout/', auth_views.logout_view),
    path('api/auth/me/', auth_views.me),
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
    return HttpResponse(index.read_bytes(), content_type='text/html')


urlpatterns += [re_path(r'^(?!api/|django-admin/|static/|media/).*$', spa)]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)