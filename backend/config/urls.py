from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_POST
from django.views.decorators.csrf import csrf_exempt
import json

from bookings.views import AdminBookingListView, AdminBookingUpdateView, BookingCreateView
from customers.views import CustomerDetailView, CustomerListCreateView, UpcomingMaintenanceView
from favorites.views import FavoriteDetailView, FavoriteListCreateView
from locations.views import LocationDetailView, LocationListView, LocationListCreateView
from reminders.views import SendWhatsAppView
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
    path('admin/', admin.site.urls),
    path('api/health/', health),
    path('api/services/', ServiceListView.as_view()),
    path('api/gallery/', GalleryListView.as_view()),
    path('api/admin/services/', ServiceListCreateView.as_view()),
    path('api/admin/services/<int:pk>/', ServiceDetailView.as_view()),
    path('api/admin/gallery/', GalleryItemListCreateView.as_view()),
    path('api/admin/gallery/<int:pk>/', GalleryItemDetailView.as_view()),
    path('api/locations/', LocationListView.as_view()),
    path('api/admin/locations/', LocationListCreateView.as_view()),
    path('api/admin/locations/<int:pk>/', LocationDetailView.as_view()),
    path('api/favorites/', FavoriteListCreateView.as_view()),
    path('api/favorites/<int:pk>/', FavoriteDetailView.as_view()),
    path('api/bookings/', BookingCreateView.as_view()),
    path('api/admin/bookings/', AdminBookingListView.as_view()),
    path('api/admin/bookings/<int:pk>/', AdminBookingUpdateView.as_view()),
    path('api/admin/customers/', CustomerListCreateView.as_view()),
    path('api/admin/customers/<int:pk>/', CustomerDetailView.as_view()),
    path('api/admin/reminders/', UpcomingMaintenanceView.as_view()),
    path('api/admin/send-whatsapp/', SendWhatsAppView.as_view()),
    path('api/admin/test-whatsapp/', test_whatsapp),
    path('api/auth/csrf/', auth_views.csrf),
    path('api/auth/login/', auth_views.login_view),
    path('api/auth/logout/', auth_views.logout_view),
    path('api/auth/me/', auth_views.me),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)