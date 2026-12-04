from rest_framework import generics
from rest_framework.permissions import AllowAny

from django.db.models import Q

from common.permissions import IsAdminUser
from .models import GalleryItem, Service
from .serializers import GalleryItemSerializer, ServiceSerializer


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
    serializer_class = ServiceSerializer
    queryset = Service.objects.all()
    pagination_class = None


class ServiceDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = ServiceSerializer
    queryset = Service.objects.all()


class GalleryItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = GalleryItemSerializer
    queryset = GalleryItem.objects.all()
    pagination_class = None


class GalleryItemDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = GalleryItemSerializer
    queryset = GalleryItem.objects.all()

    def perform_destroy(self, instance):
        from . import storage
        storage.delete_image(instance.public_id)
        instance.delete()
