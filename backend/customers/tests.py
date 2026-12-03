from django.test import TestCase

from common.phones import InvalidPhone, clean_phone, normalize_phone, phone_kind
from customers.models import Customer
from customers.serializers import CustomerSerializer


class NormalizePhoneTests(TestCase):
    def test_every_reasonable_form_lands_on_the_same_number(self):
        for raw in ('01012345678', '1012345678', '+201012345678',
                    '00201012345678', '0101 234 5678', '0101-234-5678',
                    ' 01012345678 '):
            self.assertEqual(normalize_phone(raw), '+201012345678', raw)

    def test_all_mobile_prefixes_are_accepted(self):
        for prefix in ('10', '11', '12', '15'):
            self.assertEqual(normalize_phone('0%s12345678' % prefix),
                             '+20%s12345678' % prefix)
            self.assertEqual(phone_kind('+20%s12345678' % prefix), 'mobile')

    def test_landlines_stay_landlines(self):
        self.assertEqual(normalize_phone('0233445566'), '+20233445566')
        self.assertEqual(phone_kind('+20233445566'), 'landline')
        self.assertEqual(clean_phone('0233445566'), '+20233445566')

    def test_wrong_lengths_are_rejected(self):
        for raw in ('0105737068858', '12345', '0101234567', '010123456789',
                    '0101234567890', '', 'abc', '0101234567a'):
            self.assertEqual(normalize_phone(raw), '', raw)

    def test_unknown_mobile_prefix_is_rejected(self):
        with self.assertRaises(InvalidPhone):
            clean_phone('01912345678')

    def test_blank_is_required(self):
        with self.assertRaises(InvalidPhone):
            clean_phone('')
        self.assertEqual(clean_phone('', allow_blank=True), '')


class CustomerPhoneSerializerTests(TestCase):
    def test_saves_the_canonical_form(self):
        serializer = CustomerSerializer(data={'name': 'عميل اختبار', 'phone': '01012345678'})
        self.assertTrue(serializer.is_valid(), serializer.errors)
        self.assertEqual(serializer.validated_data['phone'], '+201012345678')

    def test_rejects_a_bad_number_with_a_clear_message(self):
        serializer = CustomerSerializer(data={'name': 'عميل اختبار', 'phone': '0105737068858'})
        self.assertFalse(serializer.is_valid())
        self.assertIn('phone', serializer.errors)

    def test_duplicate_names_the_existing_customer(self):
        Customer.objects.create(name='محمود عبد الرحمن', phone='+201001234501')
        serializer = CustomerSerializer(data={'name': 'عميل تاني', 'phone': '01001234501'})
        self.assertFalse(serializer.is_valid())
        self.assertEqual(serializer.errors['duplicate_customer']['name'],
                         'محمود عبد الرحمن')
        self.assertIn('محمود عبد الرحمن', str(serializer.errors['phone'][0]))

    def test_duplicate_can_be_confirmed(self):
        Customer.objects.create(name='محمود عبد الرحمن', phone='+201001234501')
        serializer = CustomerSerializer(
            data={'name': 'عميل تاني', 'phone': '01001234501', 'confirm_duplicate': True})
        self.assertTrue(serializer.is_valid(), serializer.errors)

    def test_editing_a_customer_does_not_flag_itself(self):
        customer = Customer.objects.create(name='محمود', phone='+201001234501')
        serializer = CustomerSerializer(
            instance=customer, data={'name': 'محمود', 'phone': '01001234501'}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)


class BookingPhoneTests(TestCase):
    def test_booking_phone_is_normalised(self):
        from bookings.serializers import BookingSerializer
        self.assertEqual(BookingSerializer().validate_phone('01012345678'),
                         '+201012345678')

    def test_booking_rejects_a_bad_number(self):
        from bookings.serializers import BookingSerializer
        from rest_framework import serializers
        with self.assertRaises(serializers.ValidationError):
            BookingSerializer().validate_phone('0105737068858')


class LocationPhoneTests(TestCase):
    def test_location_phone_allows_blank_and_normalises(self):
        from locations.serializers import LocationSerializer
        self.assertEqual(LocationSerializer().validate_phone(''), '')
        self.assertEqual(LocationSerializer().validate_phone('01012345678'),
                         '+201012345678')
