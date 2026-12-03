from rest_framework import generics
from rest_framework.permissions import AllowAny

from common.permissions import IsStaffUser
from customers.models import Customer
from workshop.models import Vehicle
from common.whatsapp import notify_owner
from .models import Booking
from .serializers import BookingAdminSerializer, BookingSerializer


def link_customer_and_vehicle(booking, car_type='', car_model='', plate_number=''):
    """ربط الحجز بعميل وسيارة في السجلات (بالبحث بالموبايل واللوحة).

    العربية متخزنة في مكان واحد بس: جدول السيارات. الحجز بيبعت بيانات العربية
    اللي العميل كتبها في الفورم، والربط ده هو اللي بيحوّلها لسجل حقيقي.
    """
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

    booking.customer = customer
    booking.vehicle = vehicle
    booking.save(update_fields=['customer', 'vehicle'])


class BookingCreateView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = BookingSerializer

    def perform_create(self, serializer):
        booking = serializer.save()
        car = getattr(booking, '_car', {}) or {}
        link_customer_and_vehicle(booking, car.get('car_type', ''),
                                  car.get('car_model', ''), car.get('plate_number', ''))
        # إشعار واتساب لصاحب الورشة
        msg = (
            f"🔔 حجز جديد!\n"
            f"👤 الاسم: {booking.customer_name}\n"
            f"📱 الموبايل: {booking.phone}\n"
            f"🚗 السيارة: {booking.vehicle.label if booking.vehicle else '—'}\n"
            f"🔧 الخدمة: {booking.service.name_ar}\n"
            f"📅 الموعد: {booking.preferred_date} {booking.preferred_time}\n"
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


class AdminBookingUpdateView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = BookingAdminSerializer
    queryset = Booking.objects.select_related('service', 'customer', 'vehicle')