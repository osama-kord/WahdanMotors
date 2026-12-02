from datetime import timedelta

from django.utils import timezone
from django.db.models import ProtectedError
from rest_framework import generics, status, views
from rest_framework.response import Response

from common.permissions import IsStaffUser
from common.whatsapp import notify_owner
from .models import Customer
from .serializers import CustomerSerializer


class CustomerListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = CustomerSerializer
    queryset = Customer.objects.all()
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

    def perform_create(self, serializer):
        customer = serializer.save()
        # إشعار واتساب لصاحب الورشة
        msg = (
            f"✅ عميل جديد اتضاف!\n"
            f"👤 الاسم: {customer.name}\n"
            f"📱 الموبايل: {customer.phone}\n"
            f"🚗 السيارة: {customer.car_type} {customer.car_model}\n"
        )
        if customer.plate_number:
            msg += f"🔢 اللوحة: {customer.plate_number}\n"
        notify_owner(msg)


class CustomerDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = CustomerSerializer
    queryset = Customer.objects.all()

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {'detail': 'مش ممكن نحذف العميل ده لأن عليه أوامر شغل أو فواتير مسجلة. '
                           'اقفلهم أو احذفهم الأول، أو سيبه في القاعدة.'},
                status=status.HTTP_400_BAD_REQUEST,
            )


class UpcomingMaintenanceView(views.APIView):
    permission_classes = [IsStaffUser]

    def get(self, request):
        days = int(request.query_params.get('days', 30))
        today = timezone.localdate()
        qs = Customer.objects.filter(
            next_maintenance_date__isnull=False,
            next_maintenance_date__lte=today + timedelta(days=days),
        ).order_by('next_maintenance_date')
        data = CustomerSerializer(qs, many=True).data
        for item in data:
            due = item['next_maintenance_date']
            item['overdue'] = due < today.isoformat()
        return Response(data)