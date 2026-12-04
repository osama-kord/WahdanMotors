from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.models import Invoice, InvoiceLine, Part, WorkOrder


class AuditLogTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_user('boss', password='x', is_staff=True, is_superuser=True)
        self.staff = User.objects.create_user('tech', password='x', is_staff=True)
        self.client.force_authenticate(self.staff)
        self.part = Part.objects.create(code='P1', name_ar='فلتر', stock_qty=5, sale_price=100, cost_price=50)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345600')

    def test_stock_adjust_is_logged_with_user_before_after(self):
        self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                         {'kind': 'in', 'quantity': 3, 'reason': 'توريد'}, format='json')
        row = AuditLog.objects.get()
        self.assertEqual((row.username, row.action), ('tech', 'stock_change'))
        self.assertEqual(row.before['stock_qty'], 5)
        self.assertEqual(row.after['stock_qty'], 8)

    def test_failed_adjust_writes_nothing(self):
        self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                         {'kind': 'out', 'quantity': 99}, format='json')
        self.assertEqual(AuditLog.objects.count(), 0)

    def test_work_order_status_change_only_when_status_changes(self):
        wo = WorkOrder.objects.create(customer=self.customer, complaint='x')
        self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'complaint': 'y'}, format='json')
        self.assertEqual(AuditLog.objects.count(), 0)
        res = self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': 'in_progress'}, format='json')
        self.assertEqual(res.status_code, 200)
        row = AuditLog.objects.get()
        self.assertEqual(row.action, 'work_order_status')
        self.assertEqual((row.before['status'], row.after['status']), ('open', 'in_progress'))

    def test_part_usage_and_return_are_logged(self):
        wo = WorkOrder.objects.create(customer=self.customer, complaint='x')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/',
                               {'work_order': wo.id, 'part': self.part.id, 'quantity': 2,
                                'unit_price': '100'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        row = AuditLog.objects.get(action='stock_change')
        self.assertEqual((row.before['stock_qty'], row.after['stock_qty']), (5, 3))
        usage_id = res.data['id']
        self.client.delete(f'/api/admin/work-orders/{wo.id}/parts/{usage_id}/')
        self.assertEqual(AuditLog.objects.filter(action='stock_change').count(), 2)

    def test_payment_is_logged(self):
        inv = Invoice.objects.create(customer=self.customer, status='sent')
        InvoiceLine.objects.create(invoice=inv, description='x', quantity=1, unit_price=Decimal('200'))
        res = self.client.post(f'/api/admin/invoices/{inv.id}/pay/', {'amount': '50'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        row = AuditLog.objects.get(action='payment_create')
        self.assertEqual(row.after['payment'], '50.00')
        self.assertEqual(row.username, 'tech')

    def test_log_screen_is_admin_only_and_filters(self):
        self.client.post(f'/api/admin/parts/{self.part.id}/adjust/',
                         {'kind': 'in', 'quantity': 1}, format='json')
        self.assertEqual(self.client.get('/api/admin/audit-log/').status_code, 403)
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get('/api/admin/audit-log/').data['count'], 1)
        self.assertEqual(self.client.get('/api/admin/audit-log/', {'user': 'boss'}).data['count'], 0)
        self.assertEqual(self.client.get('/api/admin/audit-log/', {'user': 'tech'}).data['count'], 1)
        self.assertEqual(self.client.get('/api/admin/audit-log/', {'from': '2999-01-01'}).data['count'], 0)
        self.assertEqual(self.client.post('/api/admin/audit-log/', {}).status_code, 405)
