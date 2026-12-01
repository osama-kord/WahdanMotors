from rest_framework import generics

from common.permissions import IsStaffUser
from .models import Favorite
from .serializers import FavoriteSerializer


class FavoriteListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = FavoriteSerializer
    queryset = Favorite.objects.all()
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        search = self.request.query_params.get('search', '').strip()
        if search:
            from django.db.models import Q
            qs = qs.filter(
                Q(name__icontains=search) | Q(phone__icontains=search) | Q(plate_number__icontains=search)
            )
        return qs


class FavoriteDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = FavoriteSerializer
    queryset = Favorite.objects.all()
