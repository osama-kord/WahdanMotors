from datetime import timedelta

from django.utils import timezone
from django.db.models import ProtectedError
from rest_framework import generics, status, views
from rest_framework.response import Response

from common.i18n import tr
from common.permissions import IsStaffUser
from common.phones import phone_kind
from common.whatsapp import notify_owner
from audit.mixins import AuditDeleteMixin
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
            # العربية بقت في جدول السيارات، فالبحث باللوحة بيمشي على علاقة الـ vehicles
            qs = qs.filter(
                Q(name__icontains=search) | Q(phone__icontains=search)
                | Q(vehicles__plate_number__icontains=search)
                | Q(vehicles__make__icontains=search) | Q(vehicles__model__icontains=search)
            ).distinct()
        if self.request.query_params.get('favorite') in ('1', 'true', 'yes'):
            qs = qs.filter(is_favorite=True)
        return qs

    def perform_create(self, serializer):
        customer = serializer.save()
        # إشعار واتساب لصاحب الورشة
        msg = (
            f"✅ عميل جديد اتضاف!\n"
            f"👤 الاسم: {customer.name}\n"
            f"📱 الموبايل: {customer.phone}\n"
        )
        notify_owner(msg)


class CustomerDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = CustomerSerializer
    queryset = Customer.objects.all()

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {'detail': tr(request,
                              'مش ممكن نحذف العميل ده لأن عليه أوامر شغل أو فواتير أو مقايسات مسجلة. '
                              'اقفلهم أو احذفهم الأول، أو سيبه في القاعدة.',
                              'This customer has work orders, invoices or quotations on record, so '
                              'they cannot be deleted. Close or delete those first, or keep the '
                              'customer as is.')},
                status=status.HTTP_400_BAD_REQUEST,
            )


class UpcomingMaintenanceView(views.APIView):
    """مواعيد الصيانة القادمة — على مستوى العربية، لأن العميل ممكن يكون عنده أكتر من عربية."""
    permission_classes = [IsStaffUser]

    def get(self, request):
        from workshop.models import Vehicle

        from django.db.models import F, Q
        from workshop.serializers import VehicleSerializer

        days = int(request.query_params.get('days', 30))
        today = timezone.localdate()
        # مستحقة بالتاريخ (فات أو خلال المدة) أو بالكيلومترات (عدّت الفاصل) حتى لو مفيش موعد
        km_due = Q(last_service_mileage__isnull=False, mileage__isnull=False,
                   mileage__gte=F('last_service_mileage') + F('service_interval_km'))
        date_due = Q(next_maintenance_date__isnull=False,
                     next_maintenance_date__lte=today + timedelta(days=days))
        qs = Vehicle.objects.select_related('customer').filter(date_due | km_due)
        serializer = VehicleSerializer()
        data = []
        for v in qs:
            due = serializer.get_service_due(v)
            nxt = v.next_maintenance_date
            data.append({
                'id': v.id,
                'customer_id': v.customer_id,
                'name': v.customer.name,
                'phone': v.customer.phone,
                'phone_kind': phone_kind(v.customer.phone),
                'car': v.label,
                'next_maintenance_date': nxt.isoformat() if nxt else None,
                'overdue': bool(nxt and nxt < today) or due['km_due'],
                'days_left': (nxt - today).days if nxt else None,
                'reasons': ['date'] if nxt and nxt <= today else (['soon'] if nxt else []),
                'km_due': due['km_due'],
                'km_left': due['km_left'],
                'mileage': v.mileage,
                'last_service_mileage': v.last_service_mileage,
                'interval_months': v.service_interval_months,
                'interval_km': v.service_interval_km,
            })
        # الأقرب أولًا: اللي فات ميعاده أو عدّى الكيلومترات الأول، وبعدين بالتاريخ
        data.sort(key=lambda r: (r['next_maintenance_date'] or today.isoformat(), r['id']))
        return Response(data)
