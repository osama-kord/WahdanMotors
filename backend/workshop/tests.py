from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from customers.models import Customer
from workshop.models import Part, StockMovement, Vehicle, WorkOrder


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
