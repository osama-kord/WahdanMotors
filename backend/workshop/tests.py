from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from customers.models import Customer
from workshop.models import Part, StockMovement, Vehicle, WorkOrder, WorkshopSettings, add_months


class MovementApiTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.user = User.objects.create_user('staff', password='x', is_staff=True)
        self.client.force_authenticate(self.user)
        self.part = Part.objects.create(code='FLT-OIL-01', name_ar='فلتر زيت', stock_qty=5,
                                        sale_price=150, cost_price=85)
        self.customer = Customer.objects.create(name='عميل تجريبي', phone='+201012345678')
        self.wo = WorkOrder.objects.create(customer=self.customer, complaint='صيانة')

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

    def test_closing_a_work_order_sets_the_next_date_from_the_settings(self):
        self.settings_obj.service_interval_months = 4
        self.settings_obj.save()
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
        self.settings_obj.service_interval_months = 6
        self.settings_obj.save()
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
        self.settings_obj.service_interval_km = 10000
        self.settings_obj.save()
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

    def test_settings_api_reads_and_writes_the_interval(self):
        res = self.client.get('/api/admin/workshop/settings/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['service_interval_months'], 6)
        self.assertEqual(res.data['service_interval_km'], 10000)

        res = self.client.patch('/api/admin/workshop/settings/',
                                {'service_interval_months': 8, 'service_interval_km': 15000},
                                format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['service_interval_months'], 8)
        self.assertEqual(res.data['service_interval_km'], 15000)
        self.settings_obj.refresh_from_db()
        self.assertEqual(self.settings_obj.service_interval_km, 15000)

    def test_settings_api_rejects_impossible_intervals(self):
        res = self.client.patch('/api/admin/workshop/settings/',
                                {'service_interval_months': 0, 'service_interval_km': 'كثير'},
                                format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('service_interval_months', res.data)
        self.assertIn('service_interval_km', res.data)
