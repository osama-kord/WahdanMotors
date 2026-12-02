from rest_framework import generics
from rest_framework.permissions import AllowAny

from common.permissions import IsStaffUser
from customers.models import Customer
from workshop.models import Vehicle
from common.whatsapp import notify_owner
from .models import Booking
from .serializers import BookingAdminSerializer, BookingSerializer


def link_customer_and_vehicle(booking):
    """ربط الحجز بعميل وسيارة في السجلات (بالبحث بالموبايل واللوحة)."""
    if booking.customer_id:
        return
    customer = Customer.objects.filter(phone=booking.phone).first()
    if customer is None:
        customer = Customer.objects.create(
            name=booking.customer_name, phone=booking.phone,
            car_type=booking.car_type, car_model=booking.car_model,
            plate_number=booking.plate_number or '',
        )
    vehicle = None
    if booking.plate_number:
        vehicle = Vehicle.objects.filter(customer=customer, plate_number=booking.plate_number).first()
    if vehicle is None:
        vehicle = Vehicle.objects.filter(
            customer=customer, make__iexact=booking.car_type, model__iexact=booking.car_model,
        ).first()
    if vehicle is None:
        vehicle = Vehicle.objects.create(
            customer=customer, make=booking.car_type, model=booking.car_model,
            plate_number=booking.plate_number or '',
        )
    booking.customer = customer
    booking.vehicle = vehicle
    booking.save(update_fields=['customer', 'vehicle'])


class BookingCreateView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = BookingSerializer

    def perform_create(self, serializer):
        booking = serializer.save()
        link_customer_and_vehicle(booking)
        # إشعار واتساب لصاحب الورشة
        msg = (
            f"🔔 حجز جديد!\n"
            f"👤 الاسم: {booking.customer_name}\n"
            f"📱 الموبايل: {booking.phone}\n"
            f"🚗 السيارة: {booking.car_type} {booking.car_model}\n"
            f"🔧 الخدمة: {booking.service.name_ar}\n"
            f"📅 الموعد: {booking.preferred_date} {booking.preferred_time}\n"
            f"🆔 رقم الحجز: #{booking.id}"
        )
        notify_owner(msg)


class AdminBookingListView(generics.ListAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = BookingAdminSerializer

    def get_queryset(self):
        qs = Booking.objects.select_related('service')
        status = self.request.query_params.get('status')
        if status in Booking.Status.values:
            qs = qs.filter(status=status)
        return qs


class AdminBookingUpdateView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = BookingAdminSerializer
    queryset = Booking.objects.select_related('service')