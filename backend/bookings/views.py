from django.db.models import Count, Max
from rest_framework import generics
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from common.i18n import tr
from common.permissions import IsStaffUser
from customers.models import Customer
from workshop.models import Vehicle
from common.whatsapp import notify_owner
from .campaigns import clean_text
from .models import Booking
from .serializers import BookingAdminSerializer, BookingSerializer


def clean_source(value):
    """توحيد اسم المصدر: حروف صغيرة، من غير مسافات زيادة، وبحد أقصى ٦٠ حرف."""
    from .campaigns import clean_text
    return clean_text(value, 60)


def link_customer_and_vehicle(booking, car_type='', car_model='', plate_number=''):
    """ربط الحجز بعميل وسيارة في السجلات (بالبحث بالموبايل واللوحة).

    العربية متخزنة في مكان واحد بس: جدول السيارات. الحجز بيحتفظ ببيانات العربية
    اللي العميل كتبها في الفورم، والربط ده هو اللي بيحوّلها لسجل حقيقي. بيشتغل
    وقت الحجز ووقت التحويل لأمر شغل، فحجز مالوش عربية مربوطة بيتعملها سجل وقت التحويل.
    """
    car_type = (car_type or booking.car_type or '').strip()
    car_model = (car_model or booking.car_model or '').strip()
    plate_number = (plate_number or booking.plate_number or '').strip()
    if booking.customer_id and booking.vehicle_id:
        return
    customer = Customer.objects.filter(pk=booking.customer_id).first() if booking.customer_id else None
    if customer is None:
        customer = Customer.objects.filter(phone=booking.phone).first()
    if customer is None:
        customer = Customer.objects.create(name=booking.customer_name, phone=booking.phone)

    vehicle = Vehicle.objects.filter(pk=booking.vehicle_id).first() if booking.vehicle_id else None
    if vehicle is None:
        plate = (plate_number or '').strip()
        if plate:
            vehicle = Vehicle.objects.filter(customer=customer, plate_number=plate).first()
        if vehicle is None and car_type and car_model:
            vehicle = Vehicle.objects.filter(
                customer=customer, make__iexact=car_type, model__iexact=car_model,
            ).first()
        if vehicle is None and (car_type or car_model or plate):
            vehicle = Vehicle.objects.create(
                customer=customer, make=car_type or '—', model=car_model or '—', plate_number=plate,
            )
        elif vehicle is not None and plate and not vehicle.plate_number:
            # عربية موجودة من غير لوحة، والعميل كتب اللوحة في الحجز: نكمّلها
            vehicle.plate_number = plate
            vehicle.save(update_fields=['plate_number'])

    booking.customer = customer
    booking.vehicle = vehicle
    booking.save(update_fields=['customer', 'vehicle'])


class BookingCreateView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = BookingSerializer

    def create(self, request, *args, **kwargs):
        # ضغطتين ورا بعض على «تأكيد» ماينفعش يعملوا حجزين: نفس الموبايل والخدمة والميعاد بيرجّع الحجز الأول
        from django.core.exceptions import ValidationError as DjangoValidationError

        from common.phones import InvalidPhone, clean_phone
        data = request.data
        try:
            dup = Booking.objects.filter(
                phone=clean_phone(data.get('phone')), service_id=data.get('service'),
                preferred_date=data.get('preferred_date'), preferred_time=data.get('preferred_time'),
            ).exclude(status=Booking.Status.CANCELLED).order_by('id').first()
        except (InvalidPhone, DjangoValidationError, ValueError, TypeError):
            dup = None
        if dup:
            return Response(self.get_serializer(dup).data, status=200)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        booking = serializer.save()
        # المصدر: من الفورم، أو من باراميترات اللينك نفسه، وإلا "direct"
        data = self.request.data if hasattr(self.request.data, 'get') else {}
        params = self.request.query_params
        source = clean_source(
            data.get('source') or data.get('utm_source')
            or params.get('utm_source') or params.get('source')
        ) or 'direct'
        booking.source = source
        booking.utm_medium = clean_source(data.get('utm_medium') or params.get('utm_medium'))
        booking.utm_campaign = clean_text(data.get('utm_campaign') or params.get('utm_campaign'), 80)
        booking.save(update_fields=['source', 'utm_medium', 'utm_campaign'])
        link_customer_and_vehicle(booking)
        # إشعار واتساب لصاحب الورشة
        msg = (
            f"🔔 حجز جديد!\n"
            f"👤 الاسم: {booking.customer_name}\n"
            f"📱 الموبايل: {booking.phone}\n"
            f"🚗 السيارة: {booking.vehicle.label if booking.vehicle else '—'}\n"
            f"🔧 الخدمة: {booking.service.name_ar}\n"
            f"📅 الموعد: {booking.preferred_date} {booking.preferred_time}\n"
            f"📣 المصدر: {booking.source}\n"
            f"🆔 رقم الحجز: #{booking.id}"
        )
        notify_owner(msg)


class AdminBookingListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = BookingAdminSerializer

    def get_queryset(self):
        qs = Booking.objects.select_related('service', 'customer', 'vehicle')
        status = self.request.query_params.get('status')
        if status in Booking.Status.values:
            qs = qs.filter(status=status)
        return qs


class AdminBookingSourcesView(APIView):
    """عدد الحجوزات لكل مصدر — عشان نقدر نقول صرفنا كام وجالنا كام حجز."""

    permission_classes = [IsStaffUser]

    def get(self, request):
        rows = (Booking.objects.values('source')
                .annotate(count=Count('id'), last_at=Max('created_at')))
        # الحجوزات القديمة مصدرها فاضي، فبتتحسب "direct" زي الجديدة بالظبط
        merged = {}
        for row in rows:
            key = (row['source'] or 'direct').strip().lower() or 'direct'
            item = merged.setdefault(key, {'source': key, 'count': 0, 'last_at': None})
            item['count'] += row['count']
            last = row['last_at']
            if last and (item['last_at'] is None or last > item['last_at']):
                item['last_at'] = last
        sources = sorted(merged.values(), key=lambda item: (-item['count'], item['source']))
        return Response({'sources': sources, 'total': Booking.objects.count()})


class AdminBookingUpdateView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = BookingAdminSerializer
    queryset = Booking.objects.select_related('service', 'customer', 'vehicle')

    def perform_update(self, serializer):
        before = serializer.instance.status
        booking = serializer.save()
        if booking.status != before:
            from audit import logger
            from audit.models import AuditLog
            logger.log(self.request, AuditLog.Action.BOOKING_STATUS, booking,
                       f'#{booking.id} {booking.customer_name}',
                       before={'status': before}, after={'status': booking.status})

class AdminBookingConvertView(APIView):
    """حوّل الحجز لأمر شغل: العميل والعربية والشكوى بتتملّي من الحجز، والحجز يتعلّم «اتحوّل»."""

    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        from django.db import transaction
        from django.shortcuts import get_object_or_404
        from rest_framework import status as http
        from workshop.models import WorkOrder
        from workshop.serializers import WorkOrderSerializer

        with transaction.atomic():
            booking = get_object_or_404(
                Booking.objects.select_for_update().select_related('service'), pk=pk)
            existing = WorkOrder.objects.filter(booking=booking).first()
            if existing or booking.status == Booking.Status.CONVERTED:
                return Response({'detail': tr(request, 'الحجز ده اتحوّل لأمر شغل قبل كده.',
                                              'This booking was already converted to a work order.'),
                                 'work_order': existing.id if existing else None},
                                status=http.HTTP_400_BAD_REQUEST)
            if booking.status == Booking.Status.CANCELLED:
                return Response({'detail': tr(
                    request,
                    'الحجز ده ملغي، فمينفعش يتحوّل لأمر شغل.',
                    'This booking is cancelled, so it cannot be converted to a work order.')},
                                status=http.HTTP_400_BAD_REQUEST)
            if booking.status == Booking.Status.COMPLETED:
                return Response({'detail': tr(
                    request,
                    'الحجز ده مكتمل بالفعل، فمينفعش يتحوّل لأمر شغل.',
                    'This booking is already completed, so it cannot be converted to a work order.')},
                                status=http.HTTP_400_BAD_REQUEST)
            # حجوزات قديمة ممكن تكون من غير عميل: نربطها بالموبايل زي ما بيحصل مع الحجز الجديد
            link_customer_and_vehicle(booking)
            complaint = booking.service.name_ar
            if booking.notes.strip():
                complaint = f'{complaint}\n{booking.notes.strip()}'
            order = WorkOrder.objects.create(
                customer=booking.customer, vehicle=booking.vehicle, booking=booking,
                complaint=complaint, status=WorkOrder.Status.OPEN)
            booking.status = Booking.Status.CONVERTED
            booking.save(update_fields=['status'])
        return Response(WorkOrderSerializer(order).data, status=http.HTTP_201_CREATED)
