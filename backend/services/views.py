from rest_framework import generics, status
from rest_framework.response import Response
from django.db.models import ProtectedError
from audit.mixins import AuditDeleteMixin
from rest_framework.permissions import AllowAny

from django.db.models import Q

from common.i18n import tr
from common.permissions import IsAdminUser
from .models import GalleryItem, Service
from .serializers import AdminServiceSerializer, GalleryItemSerializer, ServiceSerializer


class ServiceListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = ServiceSerializer
    queryset = Service.objects.filter(is_active=True)
    pagination_class = None


class GalleryListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = GalleryItemSerializer
    queryset = GalleryItem.objects.filter(is_active=True).filter(
        Q(kind=GalleryItem.Kind.VIDEO) | ~Q(url=''))
    pagination_class = None


class ServiceListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = AdminServiceSerializer
    queryset = Service.objects.all()
    pagination_class = None


class ServiceDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = AdminServiceSerializer
    queryset = Service.objects.all()

    def audit_label(self, obj):
        return obj.name_ar

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'detail': tr(request,
                                          'مش ممكن نحذف الخدمة دي لأن عليها حجوزات. '
                                          'اخفيها بدل ما تحذفها، فتفضل الحجوزات القديمة سليمة.',
                                          'This service has bookings, so it cannot be deleted. '
                                          'Hide it instead and the old bookings stay intact.')},
                            status=status.HTTP_400_BAD_REQUEST)


class GalleryItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = GalleryItemSerializer
    queryset = GalleryItem.objects.all()
    pagination_class = None


class GalleryItemDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = GalleryItemSerializer
    queryset = GalleryItem.objects.all()

    def perform_destroy(self, instance):
        from . import storage
        storage.delete_image(instance.public_id)
        instance.delete()
