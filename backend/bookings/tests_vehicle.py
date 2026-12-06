from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from services.models import Service
from workshop.models import Invoice, InvoiceLine, Vehicle, WorkOrder

from .models import Booking
from .tests import next_working_day


class BookingVehicleTests(APITestCase):
    """الحجز لازم يوصل لأمر الشغل بعربيته ولوحتها، مهما كان الحجز اتعمل إزاي."""

    def setUp(self):
        self.admin = get_user_model().objects.create_superuser('boss', password='x')
        self.service = Service.objects.create(name_ar='تغيير زيت', name_en='Oil change', price=300)
        self.day = next_working_day()

    def book(self, **extra):
        data = {'service': self.service.id, 'customer_name': 'محمود السيد', 'phone': '01001234567',
                'preferred_date': self.day.isoformat(), 'preferred_time': '09:00'}
        data.update(extra)
        res = self.client.post('/api/bookings/', data, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return Booking.objects.get(pk=res.data['id'])

    def convert(self, booking):
        self.client.force_authenticate(self.admin)
        res = self.client.post(f'/api/admin/bookings/{booking.id}/convert/')
        self.assertEqual(res.status_code, 201, res.data)
        return WorkOrder.objects.get(booking=booking)

    def invoice_from(self, order):
        invoice = Invoice.objects.create(work_order=order, customer=order.customer, vehicle=order.vehicle,
                                         status=Invoice.Status.DRAFT)
        InvoiceLine.objects.create(invoice=invoice, description='أجرة', quantity=1, unit_price=300)
        return invoice

    def test_public_booking_car_reaches_order_and_invoice(self):
        booking = self.book(car_type='تويوتا', car_model='كورولا', plate_number='ط ن ب 5521')
        self.assertIsNotNone(booking.vehicle_id)
        self.assertEqual(booking.vehicle.label, 'تويوتا كورولا - ط ن ب 5521')

        order = self.convert(booking)
        self.assertIsNotNone(order.vehicle_id)
        self.assertEqual(order.vehicle.plate_number, 'ط ن ب 5521')

        invoice = self.invoice_from(order)
        self.assertIsNotNone(invoice.vehicle_id)
        self.assertEqual(invoice.vehicle.plate_number, 'ط ن ب 5521')

    def test_admin_list_shows_the_car_typed_on_the_booking(self):
        from .serializers import BookingAdminSerializer
        booking = self.book(car_type='نيسان', car_model='صني', plate_number='ط ن ج 1934')
        Booking.objects.filter(pk=booking.pk).update(customer=None, vehicle=None)
        booking.refresh_from_db()
        self.assertEqual(BookingAdminSerializer(booking).data['vehicle_label'], 'نيسان صني - ط ن ج 1934')

    def test_booking_without_a_linked_vehicle_gets_one_on_convert(self):
        # زي حجز قديم أو حجز اتسجل من غير ربط: بيانات العربية محفوظة مع الحجز،
        # فالتصنيع بيتم وقت التحويل بدل ما أمر الشغل يطلع من غير عربية.
        booking = self.book(car_type='نيسان', car_model='صني', plate_number='ط ن ج 1934')
        Booking.objects.filter(pk=booking.pk).update(customer=None, vehicle=None)
        booking.refresh_from_db()
        self.assertIsNone(booking.vehicle_id)

        order = self.convert(booking)
        booking.refresh_from_db()
        self.assertIsNotNone(order.vehicle_id)
        self.assertEqual(order.vehicle.plate_number, 'ط ن ج 1934')
        self.assertEqual(order.vehicle.customer_id, booking.customer_id)
        self.assertEqual(booking.vehicle_id, order.vehicle_id)

        invoice = self.invoice_from(order)
        self.assertEqual(invoice.vehicle_id, order.vehicle_id)

    def test_booking_without_a_plate_still_converts(self):
        booking = self.book(car_type='كيا', car_model='سيراتو', plate_number='')
        order = self.convert(booking)
        self.assertIsNotNone(order.vehicle_id)
        self.assertEqual(order.vehicle.plate_number, '')
        self.assertEqual(order.vehicle.label, 'كيا سيراتو')
        self.assertEqual(self.invoice_from(order).vehicle_id, order.vehicle_id)

    def test_booking_with_no_car_data_at_all_still_converts(self):
        booking = self.book()
        order = self.convert(booking)
        self.assertIsNone(order.vehicle_id)
        self.assertIsNotNone(order.customer_id)

    def test_existing_car_without_plate_gets_the_plate_from_the_booking(self):
        customer = Customer.objects.create(name='محمود السيد', phone='+201001234567')
        vehicle = Vehicle.objects.create(customer=customer, make='تويوتا', model='كورولا')
        booking = self.book(car_type='تويوتا', car_model='كورولا', plate_number='ط ن ب 5521')
        vehicle.refresh_from_db()
        self.assertEqual(vehicle.plate_number, 'ط ن ب 5521')
        self.assertEqual(booking.vehicle_id, vehicle.id)

    def test_same_plate_reuses_the_same_car_record(self):
        first = self.book(car_type='تويوتا', car_model='كورولا', plate_number='ط ن ب 5521')
        second = self.book(phone='01001234567', preferred_time='10:00', car_type='تويوتا',
                           car_model='كورولا', plate_number='ط ن ب 5521')
        self.assertEqual(first.vehicle_id, second.vehicle_id)
        self.assertEqual(Vehicle.objects.filter(customer=first.customer).count(), 1)
