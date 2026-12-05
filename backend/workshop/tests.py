from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from rest_framework.test import APITestCase

from customers.models import Customer
from workshop.models import (QualityReview, Invoice, InvoiceLine, InvoicePayment, Part, PartUsage, StockMovement,
                             Vehicle, WorkOrder, WorkOrderItem, WorkshopSettings, add_months)


class MovementApiTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.part = Part.objects.create(code='FLT-OIL-01', name_ar='فلتر زيت', stock_qty=5,
                                        sale_price=150, cost_price=85)
        self.customer = Customer.objects.create(name='عميل تجريبي', phone='+201012345678')
        self.wo = WorkOrder.objects.create(customer=self.customer, complaint='صيانة')

    def test_part_with_no_history_can_be_deleted(self):
        res = self.client.delete(f'/api/admin/parts/{self.part.id}/')
        self.assertEqual(res.status_code, 204)
        self.assertFalse(Part.objects.filter(pk=self.part.id).exists())

    def test_part_added_by_mistake_with_only_opening_stock_can_be_deleted(self):
        res = self.client.post('/api/admin/parts/', {'code': 'X-1', 'name_ar': 'غلط', 'stock_qty': 4}, format='json')
        pid = res.data['id']
        self.assertEqual(self.client.delete(f'/api/admin/parts/{pid}/').status_code, 204)
        self.assertEqual(StockMovement.objects.count(), 0)

    def test_part_with_stock_movements_cannot_be_deleted(self):
        self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                         {'kind': 'in', 'quantity': 3, 'reason': 'توريد'}, format='json')
        res = self.client.delete(f'/api/admin/parts/{self.part.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertIn('حركات مخزن', res.data['detail'])
        self.assertTrue(Part.objects.filter(pk=self.part.id).exists())
        self.assertEqual(StockMovement.objects.count(), 1)

    def test_part_used_on_a_work_order_cannot_be_deleted(self):
        PartUsage.objects.create(work_order=self.wo, part=self.part, quantity=1, unit_price=150)
        res = self.client.delete(f'/api/admin/parts/{self.part.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertTrue(Part.objects.filter(pk=self.part.id).exists())

    def test_adjust_out_refuses_more_than_available(self):
        res = self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                               {'kind': 'out', 'quantity': 9, 'reason': 'صرف'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['detail'], 'الرصيد المتاح 5 فقط')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)
        self.assertEqual(StockMovement.objects.count(), 0)

    def test_adjust_changes_balance_and_writes_a_movement(self):
        res = self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                               {'kind': 'in', 'quantity': 3, 'reason': 'توريد'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 8)
        self.assertEqual(res.data['movement']['reason'], 'توريد')

    def test_stock_count_sets_the_balance_instead_of_adding(self):
        self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                         {'kind': 'adjust', 'quantity': 2, 'reason': 'جرد'}, format='json')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 2)

    def test_issuing_a_part_to_a_work_order_refuses_more_than_available(self):
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/parts/',
                               {'work_order': self.wo.id, 'part': self.part.id, 'quantity': 7},
                               format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.data['quantity'][0], 'الرصيد المتاح 5 فقط')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)
        self.assertEqual(StockMovement.objects.count(), 0)

    def test_issuing_and_returning_a_part_writes_both_movements(self):
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/parts/',
                               {'work_order': self.wo.id, 'part': self.part.id, 'quantity': 2},
                               format='json')
        self.assertEqual(res.status_code, 201)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 3)
        out = StockMovement.objects.get()
        self.assertEqual(out.kind, 'out')
        self.assertEqual(out.reason, f'صرف على أمر شغل {self.wo.number}')

        self.client.delete(f'/api/admin/work-orders/{self.wo.id}/parts/{res.data["id"]}/')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)
        back = StockMovement.objects.exclude(pk=out.pk).get()
        self.assertEqual(back.kind, 'in')
        self.assertEqual(back.reason, f'إرجاع من أمر شغل {self.wo.number}')

    def test_movements_endpoint_returns_the_last_ten_newest_first(self):
        for i in range(12):
            self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                             {'kind': 'in', 'quantity': i + 1, 'reason': f'حركة {i}'}, format='json')

        res = self.client.get(f'/api/admin/parts/{self.part.id}/movements/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data), 10)
        self.assertEqual(res.data[0]['reason'], 'حركة 11')
        self.assertEqual(res.data[-1]['reason'], 'حركة 2')
        self.assertEqual(res.data[0]['part_name'], 'فلتر زيت')
        self.assertIn('work_order_number', res.data[0])

    def test_movements_endpoint_shows_the_work_order_number(self):
        self.client.post(f'/api/admin/work-orders/{self.wo.id}/parts/',
                         {'work_order': self.wo.id, 'part': self.part.id, 'quantity': 1},
                         format='json')
        res = self.client.get(f'/api/admin/parts/{self.part.id}/movements/')
        self.assertEqual(res.data[0]['work_order_number'], self.wo.number)

    def test_movements_endpoint_needs_a_logged_in_staff_user(self):
        self.client.force_authenticate(None)
        res = self.client.get(f'/api/admin/parts/{self.part.id}/movements/')
        self.assertIn(res.status_code, (401, 403))


class VehicleFleetTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff2', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل عربيات', phone='+201012345679')
        self.car = Vehicle.objects.create(customer=self.customer, make='تويوتا', model='يارس',
                                          year=2019, plate_number='ط ن ص 4410')
        self.other = Vehicle.objects.create(customer=self.customer, make='كيا', model='سيراتو',
                                            plate_number='ط ن د 3310')

    def test_vehicle_lists_its_open_work_order(self):
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.car, status='open')
        res = self.client.get('/api/admin/vehicles/')
        self.assertEqual(res.status_code, 200)
        row = next(v for v in res.data if v['id'] == self.car.id)
        self.assertEqual(row['open_work_order']['number'], wo.number)
        self.assertEqual(row['open_work_order']['status'], 'open')
        empty = next(v for v in res.data if v['id'] == self.other.id)
        self.assertIsNone(empty['open_work_order'])

    def test_delivered_work_order_is_not_open(self):
        WorkOrder.objects.create(customer=self.customer, vehicle=self.car, status='delivered')
        res = self.client.get('/api/admin/vehicles/')
        row = next(v for v in res.data if v['id'] == self.car.id)
        self.assertIsNone(row['open_work_order'])


class ServiceIntervalTests(APITestCase):
    """فاصل الصيانة: الإعدادات، الإغلاق بيحرّك الموعد والعداد، والاستحقاق بالكيلومترات."""

    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff3', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل صيانة', phone='+201012345680')
        self.car = Vehicle.objects.create(customer=self.customer, make='تويوتا', model='كورولا',
                                          year=2020, plate_number='ط ن ب 1234', mileage=80000)
        self.settings_obj = WorkshopSettings.get_solo()

    def _order(self, **kwargs):
        data = {'customer': self.customer, 'vehicle': self.car, 'status': 'open',
                'mileage_in': 82000}
        data.update(kwargs)
        return WorkOrder.objects.create(**data)

    def test_add_months_clamps_to_the_end_of_a_short_month(self):
        self.assertEqual(add_months(date(2026, 1, 31), 1), date(2026, 2, 28))
        self.assertEqual(add_months(date(2026, 12, 15), 2), date(2027, 2, 15))
        self.assertEqual(add_months(date(2026, 3, 10), 12), date(2027, 3, 10))

    def test_closing_a_work_order_sets_the_next_date_from_the_vehicle_interval(self):
        self.car.service_interval_months = 4
        self.car.save()
        wo = self._order(status='in_progress')
        wo.status = 'done'
        wo.save()
        self.car.refresh_from_db()
        closed_on = timezone.localdate(wo.closed_at)
        self.assertEqual(self.car.next_maintenance_date, add_months(closed_on, 4))

    def test_closing_sets_the_last_service_mileage_and_never_lowers_the_odometer(self):
        wo = self._order(status='in_progress', mileage_in=82500)
        wo.status = 'delivered'
        wo.save()
        self.car.refresh_from_db()
        self.assertEqual(self.car.last_service_mileage, 82500)
        self.assertEqual(self.car.mileage, 82500)

        # عربية عدّادها أعلى من اللي في أمر الشغل: العداد مينزلش
        wo2 = WorkOrder.objects.create(customer=self.customer, vehicle=self.car, status='open',
                                       mileage_in=81000)
        wo2.status = 'done'
        wo2.save()
        self.car.refresh_from_db()
        self.assertEqual(self.car.last_service_mileage, 81000)
        self.assertEqual(self.car.mileage, 82500)

    def test_a_typed_date_survives_while_the_order_is_still_open(self):
        wo = self._order(status='in_progress')
        typed = date(2027, 5, 20)
        self.car.next_maintenance_date = typed
        self.car.save()
        wo.description = 'شغل زيادة'
        wo.save()
        self.car.refresh_from_db()
        self.assertEqual(self.car.next_maintenance_date, typed)

    def test_a_closed_order_does_not_move_the_date_again_on_later_saves(self):
        wo = self._order(status='in_progress')
        wo.status = 'done'
        wo.save()
        self.car.refresh_from_db()
        first = self.car.next_maintenance_date

        # موظف ظبط الموعد بإيده بعد الإغلاق، والحفظ التاني مش المفروض يمسحه
        self.car.next_maintenance_date = date(2027, 1, 5)
        self.car.save()
        wo.notes = 'ملاحظة'
        wo.save()
        self.car.refresh_from_db()
        self.assertEqual(self.car.next_maintenance_date, date(2027, 1, 5))
        self.assertNotEqual(first, self.car.next_maintenance_date)

    def test_vehicle_payload_says_why_the_service_is_due(self):
        self.car.service_interval_km = 10000
        self.car.last_service_mileage = 75000
        self.car.mileage = 86000  # عدّى 10 آلاف
        self.car.next_maintenance_date = date(2026, 11, 11)
        self.car.save()
        res = self.client.get('/api/admin/vehicles/')
        row = next(v for v in res.data if v['id'] == self.car.id)
        self.assertEqual(row['last_service_mileage'], 75000)
        self.assertTrue(row['service_due']['km_due'])
        self.assertEqual(row['service_due']['km_left'], -1000)
        self.assertIn('km', row['service_due']['reasons'])

    def test_no_km_due_when_there_is_no_last_service_mileage(self):
        self.car.last_service_mileage = None
        self.car.mileage = 200000
        self.car.save()
        res = self.client.get('/api/admin/vehicles/')
        row = next(v for v in res.data if v['id'] == self.car.id)
        self.assertFalse(row['service_due']['km_due'])
        self.assertIsNone(row['service_due']['km_left'])

    def test_new_vehicle_starts_with_6_months_and_10000_km(self):
        fresh = Vehicle.objects.create(customer=self.customer, make='كيا', model='ريو')
        self.assertEqual((fresh.service_interval_months, fresh.service_interval_km), (6, 10000))

    def test_closing_uses_each_vehicles_own_months(self):
        other = Vehicle.objects.create(customer=self.customer, make='هيونداي', model='أكسنت',
                                       service_interval_months=9, service_interval_km=8000)
        self.car.service_interval_months = 3
        self.car.save()
        for car, months in ((self.car, 3), (other, 9)):
            wo = WorkOrder.objects.create(customer=self.customer, vehicle=car, status='in_progress',
                                          mileage_in=50000)
            wo.status = 'done'
            wo.save()
            car.refresh_from_db()
            self.assertEqual(car.next_maintenance_date,
                             add_months(timezone.localdate(wo.closed_at), months))

    def _due(self):
        res = self.client.get('/api/admin/vehicles/')
        return next(v for v in res.data if v['id'] == self.car.id)['service_due']

    def test_km_rule_uses_the_vehicles_own_km(self):
        self.car.last_service_mileage = 80000
        self.car.mileage = 85000  # 5000 كم
        self.car.service_interval_km = 10000
        self.car.save()
        due = self._due()
        self.assertFalse(due['km_due'])
        self.assertEqual((due['interval_km'], due['km_left']), (10000, 5000))

        self.car.service_interval_km = 4000
        self.car.save()
        due = self._due()
        self.assertTrue(due['km_due'])
        self.assertEqual((due['interval_km'], due['km_left']), (4000, -1000))

    def test_km_rule_with_a_longer_vehicle_interval_is_not_due(self):
        self.car.last_service_mileage = 70000
        self.car.mileage = 82000
        self.car.service_interval_km = 10000
        self.car.save()
        self.assertTrue(self._due()['km_due'])
        self.car.service_interval_km = 15000
        self.car.save()
        due = self._due()
        self.assertFalse(due['km_due'])
        self.assertEqual(due['km_left'], 3000)

    def test_due_payload_carries_the_intervals_without_a_source(self):
        self.car.service_interval_months = 9
        self.car.save()
        due = self._due()
        self.assertEqual(due['interval_months'], 9)
        self.assertNotIn('interval_months_source', due)
        self.assertNotIn('interval_km_source', due)

    def test_vehicle_api_saves_its_own_interval(self):
        url = f'/api/admin/vehicles/{self.car.id}/'
        res = self.client.patch(url, {'service_interval_months': 4, 'service_interval_km': 7500},
                                format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual((res.data['service_interval_months'], res.data['service_interval_km']),
                         (4, 7500))

    def test_vehicle_api_refuses_blank_or_missing_values_in_arabic(self):
        url = f'/api/admin/vehicles/{self.car.id}/'
        for body in ({'service_interval_months': ''}, {'service_interval_months': None},
                     {'service_interval_km': ''}, {'service_interval_km': None}):
            res = self.client.patch(url, body, format='json')
            self.assertEqual(res.status_code, 400, body)
            field = next(iter(body))
            self.assertIn('فاصل الصيانة', str(res.data[field][0]), body)
        self.car.refresh_from_db()
        self.assertEqual((self.car.service_interval_months, self.car.service_interval_km), (6, 10000))

    def test_vehicle_api_rejects_impossible_intervals_in_arabic(self):
        url = f'/api/admin/vehicles/{self.car.id}/'
        for body in ({'service_interval_months': 0}, {'service_interval_months': 99},
                     {'service_interval_months': 'كتير'}, {'service_interval_km': 500},
                     {'service_interval_km': 500000}, {'service_interval_km': -5},
                     {'service_interval_km': 'كتير'}):
            res = self.client.patch(url, body, format='json')
            self.assertEqual(res.status_code, 400, body)
            field = next(iter(body))
            self.assertIn('فاصل الصيانة', str(res.data[field][0]), body)

    def test_vehicle_can_be_created_with_an_interval_or_the_defaults(self):
        res = self.client.post('/api/admin/vehicles/', {
            'customer': self.customer.id, 'make': 'نيسان', 'model': 'صني',
            'service_interval_months': 12, 'service_interval_km': 20000}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['service_interval_km'], 20000)
        res = self.client.post('/api/admin/vehicles/', {
            'customer': self.customer.id, 'make': 'كيا', 'model': 'سيراتو'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data['service_interval_months'], res.data['service_interval_km']),
                         (6, 10000))
        res = self.client.post('/api/admin/vehicles/', {
            'customer': self.customer.id, 'make': 'كيا', 'model': 'ريو',
            'service_interval_months': None}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_settings_api_no_longer_has_an_interval(self):
        res = self.client.get('/api/admin/workshop/settings/')
        self.assertEqual(res.status_code, 200)
        self.assertNotIn('service_interval_months', res.data)
        self.assertNotIn('service_interval_km', res.data)
        res = self.client.patch('/api/admin/workshop/settings/', {'daily_capacity': 9}, format='json')
        self.assertEqual(res.status_code, 200)


class IntervalMigrationTests(TransactionTestCase):
    """المايجريشن بينسخ فاصل الورشة على كل عربية ملهاش فاصل، فمفيش موعد بيتغير."""

    def test_vehicles_without_an_override_get_the_workshop_values(self):
        def targets(workshop_node):
            nodes = [n for n in MigrationExecutor(connection).loader.graph.leaf_nodes()
                     if n[0] != 'workshop']
            return nodes + [('workshop', workshop_node)]

        old_targets = targets('0010_vehicle_service_interval')
        executor = MigrationExecutor(connection)
        executor.migrate(old_targets)
        old_apps = executor.loader.project_state(old_targets).apps
        Customer_ = old_apps.get_model('customers', 'Customer')
        Vehicle_ = old_apps.get_model('workshop', 'Vehicle')
        Settings_ = old_apps.get_model('workshop', 'WorkshopSettings')
        Settings_.objects.all().delete()
        Settings_.objects.create(service_interval_months=4, service_interval_km=7000)
        cust = Customer_.objects.create(name='م', phone='+201012345699')
        plain = Vehicle_.objects.create(customer=cust, make='أ', model='ب')
        own = Vehicle_.objects.create(customer=cust, make='ج', model='د',
                                      service_interval_months=9, service_interval_km=20000)

        new_targets = targets('0011_vehicle_interval_required')
        executor = MigrationExecutor(connection)
        executor.migrate(new_targets)
        new_apps = executor.loader.project_state(new_targets).apps
        V = new_apps.get_model('workshop', 'Vehicle')
        a, b = V.objects.get(pk=plain.pk), V.objects.get(pk=own.pk)
        self.assertEqual((a.service_interval_months, a.service_interval_km), (4, 7000))
        self.assertEqual((b.service_interval_months, b.service_interval_km), (9, 20000))


class DeadEndpointTests(APITestCase):
    """نقطة اختبار الواتساب القديمة اتشالت خلاص."""

    def test_test_whatsapp_endpoint_is_gone_for_anonymous_and_staff(self):
        self.assertEqual(self.client.post('/api/admin/test-whatsapp/').status_code, 404)
        User = get_user_model()
        staff = User.objects.create_user('staffx', password='x', is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.post('/api/admin/test-whatsapp/').status_code, 404)


class InvoicePaymentTests(APITestCase):
    """الدفعات: مفيش مبلغ سالب ولا أكبر من المتبقي، والمدفوع بيتحسب من الدفعات."""

    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff4', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل فواتير', phone='+201012345690')
        self.invoice = Invoice.objects.create(customer=self.customer, status='sent')
        InvoiceLine.objects.create(invoice=self.invoice, description='شغل', quantity=1, unit_price=700)

    def _pay(self, amount):
        return self.client.post(f'/api/admin/invoices/{self.invoice.id}/pay/',
                                {'amount': amount}, format='json')

    def test_total_and_balance_start_at_the_invoice_total(self):
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.total, Decimal('700.00'))
        self.assertEqual(self.invoice.balance, Decimal('700.00'))

    def test_negative_payment_is_refused(self):
        res = self._pay('-500')
        self.assertEqual(res.status_code, 400)
        self.assertIn('أكبر من صفر', res.data['detail'])
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0'))
        self.assertEqual(InvoicePayment.objects.count(), 0)

    def test_payment_on_a_draft_is_refused(self):
        self.invoice.status = 'draft'
        self.invoice.save()
        res = self._pay('100')
        self.assertEqual(res.status_code, 400)
        self.assertIn('مسودة', res.data['detail'])
        self.assertEqual(InvoicePayment.objects.count(), 0)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'draft')

    def test_zero_payment_is_refused(self):
        res = self._pay('0')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(InvoicePayment.objects.count(), 0)

    def test_payment_above_the_balance_is_refused(self):
        res = self._pay('99999')
        self.assertEqual(res.status_code, 400)
        self.assertIn('أكبر من المتبقي', res.data['detail'])
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0'))
        self.assertEqual(self.invoice.balance, Decimal('700.00'))
        self.assertNotEqual(self.invoice.status, Invoice.Status.PAID)

    def test_partial_payment_is_recorded_and_keeps_the_invoice_unpaid(self):
        res = self._pay('300')
        self.assertEqual(res.status_code, 200)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('300'))
        self.assertEqual(self.invoice.balance, Decimal('400.00'))
        self.assertNotEqual(self.invoice.status, Invoice.Status.PAID)
        self.assertEqual(self.invoice.payments.count(), 1)

    def test_full_payment_marks_the_invoice_paid(self):
        res = self._pay('700')
        self.assertEqual(res.status_code, 200)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, Invoice.Status.PAID)
        self.assertEqual(self.invoice.balance, Decimal('0'))

    def test_paying_a_fully_paid_invoice_is_refused(self):
        self._pay('700')
        res = self._pay('10')
        self.assertEqual(res.status_code, 400)

    def test_amount_paid_cannot_be_patched(self):
        res = self.client.patch(f'/api/admin/invoices/{self.invoice.id}/',
                                {'amount_paid': '700'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.amount_paid, Decimal('0'))

    def test_invoice_cannot_be_marked_paid_without_recorded_money(self):
        res = self.client.patch(f'/api/admin/invoices/{self.invoice.id}/',
                                {'status': 'paid'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, Invoice.Status.SENT)

    def test_invoice_can_be_marked_paid_after_the_money_is_recorded(self):
        self._pay('700')
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, Invoice.Status.PAID)
        self.assertEqual(self.invoice.recorded_payments(), Decimal('700.00'))


class StockIntegrityTests(APITestCase):
    """المخزن: الرصيد من الحركات بس، وإلغاء أمر الشغل بيرجع القطع."""

    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff5', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل مخزن', phone='+201012345691')
        self.part = Part.objects.create(code='FLT-TEST-01', name_ar='فلتر تجربة', stock_qty=10,
                                        sale_price=100, cost_price=60)
        self.wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        self.usage = PartUsage.objects.create(work_order=self.wo, part=self.part, quantity=3)

    def test_stock_qty_cannot_be_patched(self):
        res = self.client.patch(f'/api/admin/parts/{self.part.id}/',
                                {'stock_qty': -5}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('حركة مخزن', res.data['detail'])
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 7)

    def test_creating_a_part_with_stock_records_an_opening_movement(self):
        res = self.client.post('/api/admin/parts/', {
            'code': 'OIL-TEST-02', 'name_ar': 'زيت تجربة', 'stock_qty': 6,
            'sale_price': '200', 'cost_price': '120',
        }, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['stock_qty'], 6)
        new_part = Part.objects.get(code='OIL-TEST-02')
        movement = new_part.movements.get()
        self.assertEqual(movement.kind, StockMovement.Kind.IN)
        self.assertEqual(movement.quantity, 6)
        self.assertEqual(movement.reason, 'رصيد افتتاحي')

    def test_cancelling_a_work_order_returns_its_parts(self):
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 7)

        res = self.client.patch(f'/api/admin/work-orders/{self.wo.id}/',
                                {'status': 'cancelled'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)
        movement = self.part.movements.filter(kind=StockMovement.Kind.IN).get()
        self.assertEqual(movement.quantity, 3)
        self.assertIn('إلغاء أمر شغل', movement.reason)
        self.assertEqual(movement.work_order_id, self.wo.id)
        self.usage.refresh_from_db()
        self.assertIsNotNone(self.usage.returned_at)

    def test_cancelling_twice_does_not_return_the_parts_twice(self):
        self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'cancelled'}, format='json')
        self.wo.refresh_from_db()
        self.wo.save()
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)
        self.assertEqual(self.part.movements.filter(kind=StockMovement.Kind.IN).count(), 1)

    def test_a_cancelled_work_order_cannot_be_delivered(self):
        self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'cancelled'}, format='json')
        res = self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'delivered'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.wo.refresh_from_db()
        self.assertEqual(self.wo.status, 'cancelled')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)

    def test_cancelled_work_order_stops_counting_returned_parts_in_its_total(self):
        self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'cancelled'}, format='json')
        self.wo.refresh_from_db()
        self.assertEqual(self.wo.parts_total, Decimal('0'))


class CancelledWorkOrderInvoiceTests(APITestCase):
    """أمر شغل ملغي: الفاتورة بتتعمل بس لو فيه بند يستحق."""

    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        User = get_user_model()
        self.user = User.objects.create_user('staff6', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل ملغي', phone='+201012345692')
        self.wo = WorkOrder.objects.create(customer=self.customer, status='cancelled')

    def _create_invoice(self):
        return self.client.post(f'/api/admin/work-orders/{self.wo.id}/invoice/', {}, format='json')

    def test_an_empty_cancelled_order_refuses_the_invoice(self):
        res = self._create_invoice()
        self.assertEqual(res.status_code, 400)
        self.assertIn('مفيش حاجة تتحسب', res.data['detail'])
        self.assertEqual(Invoice.objects.count(), 0)

    def test_a_cancelled_order_with_a_labour_line_still_gets_an_invoice(self):
        WorkOrderItem.objects.create(work_order=self.wo, description='رسم تشخيص', quantity=1,
                                     unit_price=150)
        res = self._create_invoice()
        self.assertEqual(res.status_code, 201)
        invoice = Invoice.objects.get()
        self.assertEqual(invoice.work_order_id, self.wo.id)
        self.assertEqual(invoice.lines.count(), 1)
        self.assertEqual(invoice.lines.first().description, 'رسم تشخيص')

    def test_a_cancelled_order_with_a_part_still_gets_an_invoice(self):
        part = Part.objects.create(code='DIAG-PART', name_ar='قطعة تشخيص', stock_qty=4,
                                   sale_price=90, cost_price=50)
        PartUsage.objects.create(work_order=self.wo, part=part, quantity=1)
        res = self._create_invoice()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(Invoice.objects.get().lines.count(), 1)

    def test_returned_parts_alone_do_not_count_as_billable(self):
        part = Part.objects.create(code='RET-PART', name_ar='قطعة مرتجعة', stock_qty=4,
                                   sale_price=90, cost_price=50)
        open_order = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        PartUsage.objects.create(work_order=open_order, part=part, quantity=1)
        open_order.status = 'cancelled'
        open_order.save()  # الإلغاء بيرجع القطع للمخزن
        res = self.client.post(f'/api/admin/work-orders/{open_order.id}/invoice/', {}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('مفيش حاجة تتحسب', res.data['detail'])
        self.assertEqual(Invoice.objects.count(), 0)

    def test_parts_cannot_be_issued_to_a_cancelled_order(self):
        part = Part.objects.create(code='CANC-PART', name_ar='قطعة ملغي', stock_qty=4,
                                   sale_price=90, cost_price=50)
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/parts/',
                               {'work_order': self.wo.id, 'part': part.id, 'quantity': 1},
                               format='json')
        self.assertEqual(res.status_code, 400)
        part.refresh_from_db()
        self.assertEqual(part.stock_qty, 4)

    def test_an_open_order_with_no_lines_is_unchanged(self):
        self.wo.status = 'open'
        self.wo.save()
        res = self._create_invoice()
        self.assertEqual(res.status_code, 201)


class WorkOrderStateMachineTests(APITestCase):
    ALLOWED = [('draft', 'open'), ('draft', 'cancelled'), ('open', 'in_progress'),
               ('open', 'cancelled'), ('in_progress', 'waiting_parts'), ('in_progress', 'done'),
               ('in_progress', 'cancelled'), ('waiting_parts', 'in_progress'),
               ('waiting_parts', 'cancelled'), ('done', 'delivered'), ('done', 'in_progress')]

    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.user = get_user_model().objects.create_user('sm', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345670')

    def make(self, status):
        wo = WorkOrder.objects.create(customer=self.customer, complaint='x')
        WorkOrder.objects.filter(pk=wo.pk).update(status=status)
        return wo

    def move(self, wo, status):
        return self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': status}, format='json')

    def test_every_allowed_move_works(self):
        for src, dst in self.ALLOWED:
            wo = self.make(src)
            if dst == 'delivered':
                QualityReview.objects.create(work_order=wo, result='pass')
            res = self.move(wo, dst)
            self.assertEqual(res.status_code, 200, (src, dst, res.data))
            self.assertEqual(res.data['status'], dst)

    def test_every_other_move_is_refused_with_arabic_message(self):
        statuses = [c[0] for c in WorkOrder.Status.choices]
        for src in statuses:
            for dst in statuses:
                if src == dst or (src, dst) in self.ALLOWED:
                    continue
                wo = self.make(src)
                res = self.move(wo, dst)
                self.assertEqual(res.status_code, 400, (src, dst))
                self.assertTrue(res.data['status'][0], (src, dst))
                wo.refresh_from_db()
                self.assertEqual(wo.status, src)

    def test_skipping_open_to_done_is_refused(self):
        res = self.move(self.make('open'), 'done')
        self.assertEqual(res.status_code, 400)
        self.assertIn('الخطوة الجاية المسموحة', res.data['status'][0])

    def test_cancelled_and_delivered_are_final(self):
        for final in ('cancelled', 'delivered'):
            res = self.move(self.make(final), 'open')
            self.assertEqual(res.status_code, 400)
            self.assertIn('اعمل أمر شغل جديد', res.data['status'][0])

    def test_same_status_and_other_fields_still_save(self):
        wo = self.make('delivered')
        res = self.client.patch(f'/api/admin/work-orders/{wo.id}/',
                                {'status': 'delivered', 'notes': 'ملاحظة'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_new_order_can_only_start_draft_or_open(self):
        base = {'customer': self.customer.id, 'complaint': 'x'}
        self.assertEqual(self.client.post('/api/admin/work-orders/', {**base, 'status': 'delivered'},
                                          format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/admin/work-orders/', {**base, 'status': 'open'},
                                          format='json').status_code, 201)

    def test_allowed_next_is_exposed(self):
        wo = self.make('in_progress')
        res = self.client.get(f'/api/admin/work-orders/{wo.id}/')
        self.assertEqual(res.data['allowed_next'], ['waiting_parts', 'done', 'cancelled'])


class ServiceDueWorklistTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.user = get_user_model().objects.create_user('rem', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345671')
        self.today = timezone.localdate()

    def car(self, plate, **kw):
        return Vehicle.objects.create(customer=self.customer, make='تويوتا', model='يارس',
                                      plate_number=plate, **kw)

    def test_sorted_nearest_first_with_interval_and_reason(self):
        self.car('B', next_maintenance_date=self.today + timedelta(days=10),
                 service_interval_months=6, service_interval_km=10000)
        self.car('A', next_maintenance_date=self.today - timedelta(days=5),
                 service_interval_months=3, service_interval_km=5000)
        self.car('Z', next_maintenance_date=self.today + timedelta(days=90))
        rows = self.client.get('/api/admin/reminders/?days=30').data
        self.assertEqual([r['car'].split(' - ')[-1] for r in rows], ['A', 'B'])
        a = rows[0]
        self.assertTrue(a['overdue'])
        self.assertEqual(a['days_left'], -5)
        self.assertEqual((a['interval_months'], a['interval_km']), (3, 5000))
        self.assertEqual(a['reasons'], ['date'])
        self.assertEqual(rows[1]['days_left'], 10)

    def test_car_past_its_km_interval_shows_even_without_a_date(self):
        self.car('K', mileage=61000, last_service_mileage=50000, service_interval_km=10000)
        self.car('OK', mileage=55000, last_service_mileage=50000, service_interval_km=10000)
        rows = self.client.get('/api/admin/reminders/').data
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]['km_due'])
        self.assertEqual(rows[0]['km_left'], -1000)
        self.assertIsNone(rows[0]['next_maintenance_date'])
        self.assertTrue(rows[0]['overdue'])

    def test_customer_search_finds_by_make_model_and_plate(self):
        self.car('ABC123')
        for q in ('ABC123', 'تويوتا', 'يارس'):
            res = self.client.get('/api/admin/customers/', {'search': q})
            self.assertEqual(len(res.data), 1, q)


class BookingConvertTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        from bookings.models import Booking
        from services.models import Service
        self.Booking = Booking
        self.user = get_user_model().objects.create_user('conv', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='منى', phone='+201012345672')
        self.car = Vehicle.objects.create(customer=self.customer, make='كيا', model='سيراتو',
                                          plate_number='ك س 1')
        self.service = Service.objects.create(name_ar='تغيير زيت', name_en='Oil change',
                                              description_ar='x', description_en='x', price=100)
        self.booking = Booking.objects.create(
            service=self.service, customer=self.customer, vehicle=self.car,
            customer_name='منى', phone='+201012345672', notes='صوت في الفرامل',
            preferred_date=timezone.localdate(), preferred_time='10:00')

    def convert(self, booking=None):
        return self.client.post(f'/api/admin/bookings/{(booking or self.booking).id}/convert/')

    def test_convert_fills_customer_vehicle_complaint_and_marks_booking(self):
        res = self.convert()
        self.assertEqual(res.status_code, 201, res.data)
        wo = WorkOrder.objects.get(pk=res.data['id'])
        self.assertEqual((wo.customer, wo.vehicle, wo.booking), (self.customer, self.car, self.booking))
        self.assertEqual(wo.complaint, 'تغيير زيت\nصوت في الفرامل')
        self.assertEqual(wo.status, 'open')
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.status, 'converted')

    def test_second_convert_is_refused_and_creates_no_duplicate(self):
        self.convert()
        res = self.convert()
        self.assertEqual(res.status_code, 400)
        self.assertIn('اتحوّل', res.data['detail'])
        self.assertEqual(WorkOrder.objects.filter(booking=self.booking).count(), 1)

    def test_cancelled_and_completed_bookings_are_refused(self):
        for st in ('cancelled', 'completed'):
            self.Booking.objects.filter(pk=self.booking.pk).update(status=st)
            self.assertEqual(self.convert().status_code, 400, st)
        self.assertEqual(WorkOrder.objects.count(), 0)

    def test_old_booking_without_customer_gets_linked_by_phone(self):
        self.Booking.objects.filter(pk=self.booking.pk).update(customer=None, vehicle=None)
        res = self.convert()
        self.assertEqual(res.status_code, 201)
        self.assertEqual(WorkOrder.objects.get(pk=res.data['id']).customer, self.customer)

    def test_converted_status_cannot_be_set_or_left_by_hand(self):
        res = self.client.patch(f'/api/admin/bookings/{self.booking.id}/', {'status': 'converted'},
                                format='json')
        self.assertEqual(res.status_code, 400)
        self.convert()
        res = self.client.patch(f'/api/admin/bookings/{self.booking.id}/', {'status': 'pending'},
                                format='json')
        self.assertEqual(res.status_code, 400)

    def test_admin_list_exposes_the_work_order_link(self):
        wo_id = self.convert().data['id']
        rows = self.client.get('/api/admin/bookings/').data
        rows = rows.get('results', rows)
        self.assertEqual(rows[0]['work_order_id'], wo_id)

    def test_staff_only(self):
        self.client.force_authenticate(None)
        self.assertIn(self.convert().status_code, (401, 403))


class StatsAnalyticsTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.user = get_user_model().objects.create_user('st', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.user)
        self.c1 = Customer.objects.create(name='أول', phone='+201012345673')
        self.c2 = Customer.objects.create(name='تاني', phone='+201012345674')
        self.oil = Part.objects.create(code='O1', name_ar='زيت', stock_qty=2, reorder_level=3,
                                       cost_price=60, sale_price=100)
        self.filter = Part.objects.create(code='F1', name_ar='فلتر', stock_qty=20, reorder_level=3,
                                          cost_price=30, sale_price=50)

    def closed_order(self, customer, tech, labor, part=None, qty=1, status='done'):
        wo = WorkOrder.objects.create(customer=customer, technician=tech, complaint='x')
        WorkOrderItem.objects.create(work_order=wo, description='تغيير زيت', quantity=1, unit_price=labor)
        if part:
            PartUsage.objects.create(work_order=wo, part=part, quantity=qty)
        wo.status = status
        wo.save()
        return wo

    def stats(self, **q):
        return self.client.get('/api/admin/workshop/stats/', q).data

    def test_revenue_cost_and_profit_come_from_closed_orders_only(self):
        self.closed_order(self.c1, 'أحمد', 200, self.oil, 2)      # revenue 200 + 200 = 400, cost 120
        self.closed_order(self.c2, 'كريم', 100, self.filter, 1)   # revenue 100 + 50 = 150, cost 30
        WorkOrder.objects.create(customer=self.c1, complaint='لسه مفتوح')  # must not count
        d = self.stats()
        self.assertEqual(d['closed_orders'], 2)
        self.assertEqual(d['revenue'], '550.00')
        self.assertEqual(d['parts_cost'], '150.00')
        self.assertEqual(d['profit'], '400.00')
        self.assertEqual(d['labor_revenue'], '300.00')
        self.assertEqual(d['parts_revenue'], '250.00')
        self.assertEqual(d['average_order'], '275.00')

    def test_cancelled_orders_and_returned_parts_do_not_count(self):
        wo = self.closed_order(self.c1, 'أحمد', 100, self.oil, 1)
        PartUsage.objects.filter(work_order=wo).update(returned_at=timezone.now())
        wo2 = WorkOrder.objects.create(customer=self.c1, complaint='x')
        WorkOrderItem.objects.create(work_order=wo2, description='x', quantity=1, unit_price=999)
        wo2.status = 'cancelled'
        wo2.save()
        d = self.stats()
        self.assertEqual(d['revenue'], '100.00')
        self.assertEqual(d['parts_cost'], '0.00')

    def test_period_filter_excludes_old_orders(self):
        wo = self.closed_order(self.c1, 'أحمد', 100)
        WorkOrder.objects.filter(pk=wo.pk).update(closed_at=timezone.now() - timedelta(days=45))
        self.assertEqual(self.stats(days=30)['closed_orders'], 0)
        self.assertEqual(self.stats(days=60)['closed_orders'], 1)

    def test_top_services_parts_and_technicians(self):
        self.closed_order(self.c1, 'أحمد', 200, self.oil, 3)
        self.closed_order(self.c2, 'أحمد', 100, self.filter, 1)
        self.closed_order(self.c2, 'كريم', 50)
        d = self.stats()
        self.assertEqual(d['top_services'][0]['name'], 'تغيير زيت')
        self.assertEqual(d['top_services'][0]['orders'], 3)
        self.assertEqual(d['top_parts'][0], {'name': 'زيت', 'quantity': 3, 'revenue': '300.00'})
        tech = {t['name']: t for t in d['technicians']}
        self.assertEqual(tech['أحمد']['orders'], 2)
        self.assertEqual(tech['كريم']['orders'], 1)
        self.assertEqual(d['technicians'][0]['name'], 'أحمد')

    def test_low_stock_lists_every_part_at_or_below_reorder_level(self):
        names = [p['name'] for p in self.stats()['low_stock']]
        self.assertEqual(names, ['زيت'])
        self.assertEqual(self.stats()['low_stock_parts'], 1)

    def test_repeat_customers_need_two_closed_orders(self):
        self.closed_order(self.c1, 'أحمد', 100)
        self.closed_order(self.c1, 'أحمد', 50, status='delivered')
        self.closed_order(self.c2, 'أحمد', 70)
        d = self.stats()
        self.assertEqual([r['name'] for r in d['repeat_customers']], ['أول'])
        self.assertEqual(d['repeat_customers'][0]['orders'], 2)
        self.assertEqual(d['repeat_customers'][0]['spent'], '150.00')
        self.assertEqual(d['repeat_customer_count'], 1)
        self.assertEqual(d['customers_with_closed_orders'], 2)

    def test_collected_counts_real_payments_in_period(self):
        wo = self.closed_order(self.c1, 'أحمد', 100)
        inv = Invoice.objects.create(customer=self.c1, work_order=wo, status='sent')
        InvoiceLine.objects.create(invoice=inv, description='x', quantity=1, unit_price=100)
        InvoicePayment.objects.create(invoice=inv, amount=40)
        old = InvoicePayment.objects.create(invoice=inv, amount=15)
        InvoicePayment.objects.filter(pk=old.pk).update(paid_at=timezone.now() - timedelta(days=90))
        self.assertEqual(self.stats()['collected'], '40.00')

    def test_empty_workshop_returns_zeros_and_staff_only(self):
        d = self.stats()
        self.assertEqual((d['revenue'], d['profit'], d['average_order']), ('0.00', '0.00', '0.00'))
        self.assertEqual(d['technicians'], [])
        self.client.force_authenticate(None)
        self.assertIn(self.client.get('/api/admin/workshop/stats/').status_code, (401, 403))

    def test_regular_staff_do_not_get_revenue_or_profit(self):
        self.closed_order(self.c1, 'أحمد', 100)
        staff = get_user_model().objects.create_user('plain', password='x', is_staff=True)
        self.client.force_authenticate(staff)
        d = self.stats()
        for key in ('revenue', 'profit', 'parts_cost', 'technicians', 'collected', 'repeat_customers'):
            self.assertNotIn(key, d)
        self.assertIn('low_stock', d)
        self.assertIn('open_work_orders', d)


class InvoiceDraftRulesTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        from customers.models import Customer
        from django.contrib.auth import get_user_model
        self.user = get_user_model().objects.create_user('draftstaff', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345699')
        self.invoice = Invoice.objects.create(customer=self.customer, status='draft')
        InvoiceLine.objects.create(invoice=self.invoice, description='شغل', quantity=1, unit_price=500)

    def _line(self, invoice=None):
        inv = invoice or self.invoice
        return self.client.post(f'/api/admin/invoices/{inv.id}/lines/',
                                {'invoice': inv.id, 'description': 'بند', 'quantity': 1, 'unit_price': 10}, format='json')

    def test_draft_is_not_unpaid_or_spend(self):
        res = self.client.get('/api/admin/workshop/stats/')
        self.assertEqual(res.data['unpaid_invoices'], 0)
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        res = self.client.get('/api/admin/workshop/stats/')
        self.assertEqual(res.data['unpaid_invoices'], 1)

    def test_lines_locked_after_sent(self):
        self.assertEqual(self._line().status_code, 201)
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        self.assertEqual(self._line().status_code, 400)
        line = self.invoice.lines.first()
        res = self.client.delete(f'/api/admin/invoices/{self.invoice.id}/lines/{line.id}/')
        self.assertEqual(res.status_code, 400)
        res = self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'discount': 5}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_back_to_draft_unlocks_when_no_payments(self):
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        res = self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'draft'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self._line().status_code, 201)

    def test_void_blocked_with_payments_allowed_without(self):
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        self.client.post(f'/api/admin/invoices/{self.invoice.id}/pay/', {'amount': 100}, format='json')
        res = self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'void'}, format='json')
        self.assertEqual(res.status_code, 400)
        other = Invoice.objects.create(customer=self.customer, status='sent')
        res = self.client.patch(f'/api/admin/invoices/{other.id}/', {'status': 'void'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_public_link_closed_on_draft_open_on_sent(self):
        tok = self.invoice.public_token
        self.assertEqual(self.client.get(f'/api/invoices/{tok}/').status_code, 404)
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        self.assertEqual(self.client.get(f'/api/invoices/{tok}/').status_code, 200)


class DeleteAuditAndReversalTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        from customers.models import Customer
        from django.contrib.auth import get_user_model
        from audit.models import AuditLog
        self.AuditLog = AuditLog
        self.user = get_user_model().objects.create_superuser('delsuper', password='x')
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل حذف', phone='+201012345677')
        self.invoice = Invoice.objects.create(customer=self.customer, status='draft')
        self.line = InvoiceLine.objects.create(invoice=self.invoice, description='شغل', quantity=1, unit_price=500)

    def test_line_delete_is_audited(self):
        res = self.client.delete(f'/api/admin/invoices/{self.invoice.id}/lines/{self.line.id}/')
        self.assertEqual(res.status_code, 204)
        row = self.AuditLog.objects.get(action='delete')
        self.assertIn('شغل', row.object_label)
        self.assertEqual(row.object_type, 'invoiceline')

    def test_refused_delete_is_not_audited(self):
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        res = self.client.delete(f'/api/admin/invoices/{self.invoice.id}/lines/{self.line.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertFalse(self.AuditLog.objects.filter(action='delete').exists())

    def test_service_with_bookings_gives_clear_message(self):
        from bookings.models import Booking
        from services.models import Service
        svc = Service.objects.create(name_ar='خدمة', name_en='Svc', description_ar='x', description_en='x', price=100, duration_minutes=30)
        import datetime
        Booking.objects.create(service=svc, customer_name='ع', phone='01000000000', preferred_date=datetime.date.today(), preferred_time=datetime.time(10, 0))
        res = self.client.delete(f'/api/admin/services/{svc.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertIn('حجوزات', res.data['detail'])

    def test_payment_reversal_is_a_logged_entry(self):
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        self.client.post(f'/api/admin/invoices/{self.invoice.id}/pay/', {'amount': 500}, format='json')
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'paid')
        pay = InvoicePayment.objects.get(amount=500)
        res = self.client.post(f'/api/admin/invoices/{self.invoice.id}/payments/{pay.id}/reverse/', {'note': 'غلط'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'sent')
        self.assertEqual(self.invoice.amount_paid, Decimal('0'))
        self.assertEqual(InvoicePayment.objects.count(), 2)
        self.assertTrue(self.AuditLog.objects.filter(action='payment_reverse').exists())
        again = self.client.post(f'/api/admin/invoices/{self.invoice.id}/payments/{pay.id}/reverse/', {}, format='json')
        self.assertEqual(again.status_code, 400)
        rev = InvoicePayment.objects.get(amount=-500)
        self.assertEqual(self.client.post(f'/api/admin/invoices/{self.invoice.id}/payments/{rev.id}/reverse/', {}, format='json').status_code, 400)


    def test_reverse_one_of_two_payments_with_blank_reason(self):
        """نفس حالة الموقع: دفعتين، عكس بسبب فاضي، والفاتورة ترجع من مدفوعة لمرسلة."""
        self.client.patch(f'/api/admin/invoices/{self.invoice.id}/', {'status': 'sent'}, format='json')
        self.client.post(f'/api/admin/invoices/{self.invoice.id}/pay/', {'amount': 200, 'method': 'cash'}, format='json')
        self.client.post(f'/api/admin/invoices/{self.invoice.id}/pay/', {'amount': 300, 'method': 'transfer'}, format='json')
        self.invoice.refresh_from_db()
        self.assertEqual(self.invoice.status, 'paid')
        last = InvoicePayment.objects.get(amount=300)
        for body in ({'note': ''}, {}, {'note': None}):
            Invoice.objects.filter(pk=self.invoice.pk).update(status='paid')
            res = self.client.post(f'/api/admin/invoices/{self.invoice.id}/payments/{last.id}/reverse/', body, format='json')
            self.assertEqual(res.status_code, 200, res.content)
            self.assertEqual(res.data['status'], 'sent')
            self.assertEqual(Decimal(str(res.data['amount_paid'])), Decimal('200'))
            self.assertEqual(Decimal(str(res.data['balance'])), Decimal('300'))
            InvoicePayment.objects.filter(reversal_of=last).delete()


    def test_reverse_wallet_and_mixed_method_payments(self):
        """نفس بيانات اللايف: دفعتين محفظة، وكمان فاتورة فيها محفظة وكارت."""
        for methods in (('wallet', 'wallet'), ('wallet', 'card')):
            inv = Invoice.objects.create(customer=self.customer, status='sent')
            InvoiceLine.objects.create(invoice=inv, description='شغل', quantity=1, unit_price=2000)
            for m in methods:
                r = self.client.post(f'/api/admin/invoices/{inv.id}/pay/', {'amount': 1000, 'method': m}, format='json')
                self.assertEqual(r.status_code, 200, r.content)
            inv.refresh_from_db()
            self.assertEqual(inv.status, 'paid')
            for pay in InvoicePayment.objects.filter(invoice=inv).order_by('-id'):
                res = self.client.post(f'/api/admin/invoices/{inv.id}/payments/{pay.id}/reverse/', {'note': ''}, format='json')
                self.assertEqual(res.status_code, 200, res.content)
            inv.refresh_from_db()
            self.assertEqual(inv.status, 'sent')
            self.assertEqual(inv.amount_paid, Decimal('0'))


class E2EFindingsTests(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        from django.contrib.auth import get_user_model
        self.user = get_user_model().objects.create_superuser('e2e', password='x')
        self.client.force_authenticate(self.user)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345611')
        self.car = Vehicle.objects.create(customer=self.customer, make='تويوتا', model='كورولا', plate_number='أ ب ج 123')

    def _done_order(self, status='done'):
        return WorkOrder.objects.create(customer=self.customer, vehicle=self.car, status=status)

    def test_delivered_order_is_locked(self):
        wo = self._done_order('delivered')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/items/',
                               {'work_order': wo.id, 'description': 'x', 'quantity': 1, 'unit_price': 10}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('اتسلّم', res.data['detail'])
        item = WorkOrderItem.objects.create(work_order=wo, description='y', quantity=1, unit_price=5)
        self.assertEqual(self.client.delete(f'/api/admin/work-orders/{wo.id}/items/{item.id}/').status_code, 400)
        self.assertTrue(WorkOrderItem.objects.filter(pk=item.pk).exists())
        self.assertEqual(self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'discount': 50}, format='json').status_code, 400)
        part = Part.objects.create(code='P1', name_ar='قطعة', sale_price=10, cost_price=5, stock_qty=5)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/',
                               {'work_order': wo.id, 'part': part.id, 'quantity': 1, 'unit_price': 10}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_cannot_deliver_while_invoice_is_void(self):
        wo = self._done_order('done')
        Invoice.objects.create(customer=self.customer, work_order=wo, status='void')
        res = self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': 'delivered'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('ملغية', str(res.data))
        wo.refresh_from_db()
        self.assertEqual(wo.status, 'done')
        Invoice.objects.create(customer=self.customer, work_order=wo, status='sent')
        QualityReview.objects.create(work_order=wo, result='pass')
        res = self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': 'delivered'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_empty_invoice_cannot_be_sent(self):
        inv = Invoice.objects.create(customer=self.customer, status='draft')
        res = self.client.patch(f'/api/admin/invoices/{inv.id}/', {'status': 'sent'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('فاضية', res.data['detail'])
        InvoiceLine.objects.create(invoice=inv, description='شغل', quantity=1, unit_price=100)
        self.assertEqual(self.client.patch(f'/api/admin/invoices/{inv.id}/', {'status': 'sent'}, format='json').status_code, 200)

    def test_parts_reject_negative_values(self):
        base = {'code': 'N1', 'name_ar': 'قطعة', 'name_en': 'p', 'unit': 'قطعة', 'cost_price': 10, 'sale_price': 20,
                'reorder_level': 2, 'location': ''}
        for field, text in (('cost_price', 'التكلفة'), ('sale_price', 'البيع'), ('reorder_level', 'إعادة الطلب'),
                            ('stock_qty', 'الافتتاحي')):
            body = dict(base, **{field: -1})
            res = self.client.post('/api/admin/parts/', body, format='json')
            self.assertEqual(res.status_code, 400, field)
            self.assertIn(text, str(res.data), field)
        self.assertEqual(Part.objects.count(), 0)
        ok = self.client.post('/api/admin/parts/', dict(base, stock_qty=3), format='json')
        self.assertEqual(ok.status_code, 201)
        res = self.client.patch(f"/api/admin/parts/{ok.data['id']}/", {'sale_price': -5}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_duplicate_plate_warns_until_confirmed(self):
        other = Customer.objects.create(name='تاني', phone='+201012345622')
        body = {'customer': other.id, 'make': 'نيسان', 'model': 'صني', 'plate_number': 'ا ب ج 123'.replace('ا', 'أ')}
        res = self.client.post('/api/admin/vehicles/', body, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('اللوحة دي متسجلة', res.data['plate_number'][0])
        self.assertIn('duplicate_vehicle', res.data)
        res = self.client.post('/api/admin/vehicles/', dict(body, confirm_duplicate=True), format='json')
        self.assertEqual(res.status_code, 201)
        res = self.client.patch(f'/api/admin/vehicles/{self.car.id}/', {'color': 'أبيض'}, format='json')
        self.assertEqual(res.status_code, 200)

    def test_duplicate_phone_warns_until_confirmed(self):
        res = self.client.post('/api/admin/customers/', {'name': 'نسخة', 'phone': '01012345611'}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('duplicate_customer', res.data)

    def test_public_booking_double_submit_creates_one(self):
        from services.models import Service
        from bookings.models import Booking
        svc = Service.objects.create(name_ar='خدمة', name_en='s', duration_minutes=30, price=100)
        day = timezone.localdate() + timedelta(days=3)
        while WorkshopSettings.get_solo().hours_for(day.weekday()) is None:
            day += timedelta(days=1)
        body = {'service': svc.id, 'customer_name': 'أحمد', 'phone': '01055550001',
                'preferred_date': str(day), 'preferred_time': '10:00'}
        self.client.force_authenticate(None)
        first = self.client.post('/api/bookings/', body, format='json')
        self.assertEqual(first.status_code, 201, first.data)
        second = self.client.post('/api/bookings/', body, format='json')
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data['id'], first.data['id'])
        self.assertEqual(Booking.objects.count(), 1)

    def test_booking_status_change_is_audited(self):
        from services.models import Service
        from bookings.models import Booking
        from audit.models import AuditLog
        svc = Service.objects.create(name_ar='خدمة', name_en='s', duration_minutes=30, price=100)
        b = Booking.objects.create(service=svc, customer_name='ع', phone='+201055550002',
                                   preferred_date=timezone.localdate(), preferred_time='10:00')
        res = self.client.patch(f'/api/admin/bookings/{b.id}/', {'status': 'confirmed'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(AuditLog.objects.filter(action='booking_status').count(), 1)

    def test_service_errors_name_the_field_and_english_is_optional(self):
        res = self.client.post('/api/admin/services/', {'name_ar': 'خدمة', 'price': -5, 'duration_minutes': 30}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('السعر', res.data['price'][0])
        res = self.client.post('/api/admin/services/', {'name_ar': 'خدمة', 'duration_minutes': -1}, format='json')
        self.assertIn('المدة', res.data['duration_minutes'][0])
        res = self.client.post('/api/admin/services/', {'name_ar': 'خدمة', 'name_en': '', 'price': 10, 'duration_minutes': 30}, format='json')
        self.assertEqual(res.status_code, 201)

    def test_gallery_video_without_english_title_saves(self):
        res = self.client.post('/api/admin/gallery/', {'kind': 'video', 'title_ar': 'فيديو', 'title_en': '',
                                                         'video_url': 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
                                                         'is_active': True, 'sort_order': 0}, format='multipart')
        self.assertEqual(res.status_code, 201, res.data)
