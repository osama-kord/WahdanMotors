from rest_framework import generics

from common.permissions import IsAdminUser

from .models import SiteContent
from .serializers import SiteContentSerializer


class SiteContentAdminView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = SiteContentSerializer
    http_method_names = ['get', 'patch', 'head', 'options']

    def get_object(self):
        return SiteContent.get_solo()
