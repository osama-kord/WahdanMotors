from rest_framework import generics
from rest_framework.permissions import AllowAny

from audit.mixins import AuditDeleteMixin
from common.permissions import IsAdminUser
from .models import Location
from .serializers import LocationSerializer


class LocationListView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = LocationSerializer
    queryset = Location.objects.filter(is_active=True)
    pagination_class = None

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['lang'] = self.request.LANGUAGE_CODE
        return ctx


class LocationListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = LocationSerializer
    queryset = Location.objects.all()
    pagination_class = None

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['lang'] = self.request.LANGUAGE_CODE
        return ctx


class LocationDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = LocationSerializer
    queryset = Location.objects.all()

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx['lang'] = self.request.LANGUAGE_CODE
        return ctx
