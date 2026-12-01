from rest_framework import generics
from rest_framework.permissions import AllowAny

from common.permissions import IsStaffUser
from common.whatsapp import notify_owner
from .models import Booking
from .serializers import BookingAdminSerializer, BookingSerializer


class BookingCreateView(generics.CreateAPIView):
    permission_classes = [AllowAny]
    serializer_class = BookingSerializer

    def perform_create(self, serializer):
        booking = serializer.save()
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