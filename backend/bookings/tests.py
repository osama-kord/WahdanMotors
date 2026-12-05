from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from services.models import Service
from workshop.models import Invoice, InvoiceLine, WorkOrder, WorkOrderItem, WorkshopSettings

from .campaigns import campaign_key, source_key
from .models import Booking


def next_working_day():
    s = WorkshopSettings.get_solo()
    d = date.today() + timedelta(days=1)
    for _ in range(14):
        if str(d.weekday()) in s.day_list:
            return d
        d += timedelta(days=1)
    return d


class CampaignAttributionTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_superuser('boss', password='x')
        self.service = Service.objects.create(name_ar='تغيير زيت', name_en='Oil change', price=300)
        # الحملات إضافة مقفولة افتراضيًا، فبنفتحها عشان نقدر نقرا تقريرها
        settings = WorkshopSettings.get_solo()
        settings.addon_campaigns = True
        settings.save()

    def book(self, **extra):
        day = next_working_day()
        phone = f'0101{Booking.objects.count():07d}'
        data = {'service': self.service.id, 'customer_name': 'عميل تجريبي', 'phone': phone,
                'preferred_date': day.isoformat(), 'preferred_time': f'{9 + Booking.objects.count() % 8:02d}:00', **extra}
        res = self.client.post('/api/bookings/', data, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return Booking.objects.get(pk=res.data['id'])

    def invoice_for(self, booking, status, price, paid=0):
        self.client.force_authenticate(self.admin)
        res = self.client.post(f'/api/admin/bookings/{booking.id}/convert/')
        self.assertEqual(res.status_code, 201, res.data)
        wo = WorkOrder.objects.get(booking=booking)
        inv = Invoice.objects.create(work_order=wo, customer=wo.customer, status=status, amount_paid=paid)
        InvoiceLine.objects.create(invoice=inv, description='أجرة', quantity=1, unit_price=price)
        return wo, inv

    def test_keys_group_spellings(self):
        self.assertEqual(source_key(' Facebook '), 'facebook')
        self.assertEqual(source_key('FB'), 'facebook')
        self.assertEqual(source_key('direct'), '')
        self.assertEqual(campaign_key('Winter_Check-up'), 'winter check up')
        self.assertEqual(campaign_key('winter  check up'), 'winter check up')

    def test_utm_stored_and_survives_to_work_order_and_invoice(self):
        b = self.book(source='Facebook', utm_medium='cpc', utm_campaign='Winter_Checkup')
        self.assertEqual((b.source, b.utm_medium, b.utm_campaign), ('facebook', 'cpc', 'winter_checkup'))
        wo, inv = self.invoice_for(b, 'sent', 500)
        wo.refresh_from_db()
        self.assertEqual((wo.source, wo.utm_campaign), ('facebook', 'winter_checkup'))
        self.assertEqual((inv.source, inv.utm_campaign), ('facebook', 'winter_checkup'))
        # الحجز يتمسح: المصدر يفضل على أمر الشغل والفاتورة
        b.delete()
        wo.refresh_from_db()
        inv.refresh_from_db()
        self.assertIsNone(wo.booking_id)
        self.assertEqual(wo.utm_campaign, 'winter_checkup')
        self.assertEqual(inv.utm_campaign, 'winter_checkup')

    def test_very_long_campaign_name_does_not_lose_the_booking(self):
        b = self.book(source='x' * 200, utm_campaign='y' * 300)
        self.assertEqual(len(b.source), 60)
        self.assertEqual(len(b.utm_campaign), 80)

    def test_query_string_params_are_used(self):
        day = next_working_day()
        res = self.client.post('/api/bookings/?utm_source=instagram&utm_campaign=reels', {
            'service': self.service.id, 'customer_name': 'منى', 'phone': '01011111111',
            'preferred_date': day.isoformat(), 'preferred_time': '10:00'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(Booking.objects.get(pk=res.data['id']).source, 'instagram')

    def test_no_params_means_direct_and_goes_to_no_campaign(self):
        b = self.book()
        self.assertEqual(b.source, 'direct')
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/admin/campaigns/').data
        self.assertEqual(data['rows'], [])
        self.assertEqual(data['no_campaign']['bookings'], 1)
        self.assertEqual(data['total']['bookings'], 1)

    def test_report_money_and_reconciliation(self):
        a1 = self.book(source='facebook', utm_campaign='winter_checkup')
        a2 = self.book(source='FB', utm_campaign='Winter-Checkup')
        b1 = self.book(source='instagram', utm_campaign='reels')
        self.book()
        self.book(source='google')
        a3 = self.book(source='facebook', utm_campaign='winter_checkup')
        Booking.objects.filter(pk=a3.pk).update(status='cancelled')
        self.invoice_for(a1, 'paid', 1000, paid=1000)
        wo, inv = self.invoice_for(a2, 'draft', 400)       # مسودة: لسه ما اتفوترتش
        WorkOrderItem.objects.create(work_order=wo, description='أجرة', quantity=1, unit_price=400)
        self.invoice_for(b1, 'void', 700)                  # ملغية: مش فلوس

        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/admin/campaigns/').data
        rows = {(r['source'], r['campaign']): r for r in data['rows']}
        win = rows[('facebook', 'winter_checkup')]
        self.assertEqual((win['bookings'], win['cancelled'], win['work_orders']), (3, 1, 2))
        self.assertEqual(Decimal(win['invoiced']), Decimal('1000.00'))
        self.assertEqual(Decimal(win['collected']), Decimal('1000.00'))
        self.assertEqual(win['waiting'], 1)
        self.assertEqual(Decimal(win['waiting_value']), Decimal('400.00'))
        reels = rows[('instagram', 'reels')]
        self.assertEqual(Decimal(reels['invoiced']), Decimal('0.00'))
        self.assertEqual(reels['waiting'], 1)
        self.assertIn(('google', ''), rows)
        self.assertEqual(data['no_campaign']['bookings'], 1)
        self.assertEqual(data['total']['bookings'], 6)
        self.assertEqual(sum(r['bookings'] for r in data['rows']) + data['no_campaign']['bookings'], 6)
        self.assertEqual(Decimal(data['total']['invoiced']), Decimal('1000.00'))
        self.assertEqual(data['best']['campaign'], 'winter_checkup')
        self.assertEqual(data['best']['basis'], 'money')

    def test_date_range_filters_and_validates(self):
        old = self.book(source='facebook', utm_campaign='old')
        Booking.objects.filter(pk=old.pk).update(created_at=old.created_at - timedelta(days=40))
        self.book(source='google', utm_campaign='new')
        self.client.force_authenticate(self.admin)
        recent = (date.today() - timedelta(days=7)).isoformat()
        data = self.client.get('/api/admin/campaigns/', {'from': recent}).data
        self.assertEqual([r['campaign'] for r in data['rows']], ['new'])
        self.assertEqual(len(self.client.get('/api/admin/campaigns/').data['rows']), 2)
        self.assertEqual(self.client.get('/api/admin/campaigns/', {'from': 'nope'}).status_code, 400)
        self.assertEqual(self.client.get('/api/admin/campaigns/', {'from': '2026-12-05', 'to': '2026-12-01'}).status_code, 400)

    def test_empty_range_has_no_best(self):
        self.client.force_authenticate(self.admin)
        data = self.client.get('/api/admin/campaigns/').data
        self.assertIsNone(data['best'])
        self.assertEqual(data['total']['bookings'], 0)

    def test_staff_cannot_see_money(self):
        staff = get_user_model().objects.create_user('s', password='x', is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.get('/api/admin/campaigns/').status_code, 403)
        self.client.force_authenticate(None)
        self.assertIn(self.client.get('/api/admin/campaigns/').status_code, (401, 403))
