from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.addons import ADDONS, flags, set_all
from workshop.models import (Part, PartUsage, Quotation, WorkTask as Task, Vehicle, Warranty, WorkOrder, WorkOrderItem)

U = get_user_model()

# لكل إضافة: كتابة لازم تتمنع لما تتقفل، وقراءة لازم تفضل شغالة للمدير
WRITES = {
    'quotations': ('post', '/api/admin/quotations/'),
    'inspections': ('post', '/api/admin/inspection-templates/seed-defaults/'),
    'technicians': ('post', '/api/admin/technicians/'),
    'accounting': ('post', '/api/admin/expenses/'),
    'warranty': ('post', '/api/admin/work-orders/1/warranty-claims/'),
}
READS = {
    'quotations': '/api/admin/quotations/',
    'inspections': '/api/admin/inspections/',
    'technicians': '/api/admin/technicians/',
    'accounting': '/api/admin/expenses/',
    'warranty': '/api/admin/warranties/',
}


class Base(APITestCase):
    def setUp(self):
        self.boss = U.objects.create_user('aboss', password='x', is_staff=True, is_superuser=True)
        self.staff = U.objects.create_user('astaff', password='x', is_staff=True)
        self.client.force_authenticate(self.boss)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345644')
        self.vehicle = Vehicle.objects.create(customer=self.customer, make='نيسان', model='صني')
        self.part = Part.objects.create(code='A1', name_ar='فلتر', cost_price=50, sale_price=100, stock_qty=10,
                                        warranty_days=30)


class SwitchApiTests(Base):
    def test_all_off_by_default(self):
        self.assertEqual(flags(), {k: False for k in ADDONS})
        self.assertEqual(self.client.get('/api/admin/addons/').data['addons'], {k: False for k in ADDONS})

    def test_staff_can_read_but_not_switch(self):
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get('/api/admin/addons/').status_code, 200)
        self.assertEqual(self.client.patch('/api/admin/addons/', {'addons': {'warranty': True}}, format='json').status_code, 403)
        self.assertFalse(flags()['warranty'])

    def test_anonymous_cannot_read(self):
        self.assertIn(APIClient().get('/api/admin/addons/').status_code, (401, 403))

    def test_admin_switches_each_addon_and_it_is_audited(self):
        for key in ADDONS:
            res = self.client.patch('/api/admin/addons/', {'addons': {key: True}}, format='json')
            self.assertEqual(res.status_code, 200, res.data)
            self.assertTrue(res.data['addons'][key])
            log = AuditLog.objects.filter(action='addon_toggle').order_by('-id').first()
            self.assertEqual(log.after, {key: True})
            self.assertEqual(log.before, {key: False})
            self.assertEqual(log.username, 'aboss')
        self.assertEqual(AuditLog.objects.filter(action='addon_toggle').count(), len(ADDONS))
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': False}}, format='json')
        self.assertFalse(flags()['warranty'])

    def test_same_value_is_not_logged_and_bad_input_refused(self):
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': False}}, format='json')
        self.assertEqual(AuditLog.objects.filter(action='addon_toggle').count(), 0)
        for body in ({'addons': {'nope': True}}, {'addons': {'warranty': 'yes'}}, {'addons': {}}):
            self.assertEqual(self.client.patch('/api/admin/addons/', body, format='json').status_code, 400)


class GateTests(Base):
    def test_write_refused_when_off_read_still_works(self):
        for key, (method, url) in WRITES.items():
            res = getattr(self.client, method)(url, {}, format='json')
            self.assertEqual(res.status_code, 403, key)
            self.assertEqual(res.json()['addon'], key)
            self.assertIn('مقفولة', res.json()['detail'])
            self.assertEqual(self.client.get(READS[key]).status_code, 200, key)

    def test_write_reaches_the_view_when_on(self):
        for key, (method, url) in WRITES.items():
            set_all(False)
            self.client.patch('/api/admin/addons/', {'addons': {key: True}}, format='json')
            res = getattr(self.client, method)(url, {}, format='json')
            self.assertNotIn('addon', res.json() if res.status_code != 204 else {}, key)

    def test_one_switch_does_not_open_another(self):
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': True}}, format='json')
        self.assertEqual(self.client.post('/api/admin/quotations/', {}, format='json').status_code, 403)
        self.assertEqual(self.client.post('/api/admin/expenses/', {}, format='json').status_code, 403)

    def test_core_endpoints_are_never_gated(self):
        self.assertEqual(self.client.get('/api/admin/work-orders/').status_code, 200)
        res = self.client.post('/api/admin/work-orders/', {'customer': self.customer.id, 'vehicle': self.vehicle.id,
                                                          'complaint': 'x', 'status': 'open'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(self.client.get('/api/admin/parts/').status_code, 200)
        self.assertEqual(self.client.get('/api/admin/invoices/').status_code, 200)


class RulesTests(Base):
    def wo(self, status='in_progress'):
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle, status=status)
        WorkOrderItem.objects.create(work_order=wo, description='شغل', quantity=1, unit_price=100, warranty_days=60)
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=1)
        return wo

    def deliver(self, wo):
        r = self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': 'done'}, format='json')
        if r.status_code != 200:
            return r
        return self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'status': 'delivered'}, format='json')

    def test_technicians_off_delivery_needs_no_review_or_task_closure(self):
        wo = self.wo()
        Task.objects.create(work_order=wo, title='مهمة مفتوحة', status='pending')
        res = self.deliver(wo)
        self.assertEqual(res.status_code, 200, res.data)
        wo.refresh_from_db()
        self.assertEqual(wo.status, 'delivered')

    def test_technicians_on_delivery_needs_review_and_closed_tasks(self):
        self.client.patch('/api/admin/addons/', {'addons': {'technicians': True}}, format='json')
        wo = self.wo()
        Task.objects.create(work_order=wo, title='مهمة مفتوحة', status='pending')
        res = self.deliver(wo)
        self.assertEqual(res.status_code, 400)
        self.assertIn('مهمة', str(res.data))
        Task.objects.filter(work_order=wo).update(status='done')
        res = self.deliver(wo)
        self.assertEqual(res.status_code, 400)
        self.assertIn('مراجعة جودة', str(res.data))
        self.client.post(f'/api/admin/work-orders/{wo.id}/quality/', {'result': 'pass'}, format='json')
        self.assertEqual(self.deliver(wo).status_code, 200)

    def test_quotation_blocks_manual_lines_only_while_on(self):
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': True}}, format='json')
        wo = self.wo('open')
        q = self.client.post('/api/admin/quotations/', {'customer': self.customer.id, 'vehicle': self.vehicle.id,
                                                       'work_order': wo.id}, format='json')
        self.assertEqual(q.status_code, 201, q.data)
        url = f'/api/admin/work-orders/{wo.id}/items/'
        body = {'work_order': wo.id, 'description': 'زيادة', 'quantity': 1, 'unit_price': 10}
        self.assertEqual(self.client.post(url, body, format='json').status_code, 400)
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': False}}, format='json')
        r = self.client.post(url, body, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        # البيانات لسه موجودة وبتظهر لما الإضافة ترجع
        self.assertEqual(Quotation.objects.count(), 1)
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': True}}, format='json')
        self.assertEqual(len(self.client.get('/api/admin/quotations/').json()), 1)
        self.assertEqual(self.client.post(url, body, format='json').status_code, 400)

    def test_warranty_created_only_while_on(self):
        wo = self.wo()
        self.assertEqual(self.deliver(wo).status_code, 200)
        self.assertEqual(Warranty.objects.count(), 0)
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': True}}, format='json')
        wo2 = self.wo()
        self.assertEqual(self.deliver(wo2).status_code, 200)
        self.assertEqual(Warranty.objects.filter(work_order=wo2).count(), 2)

    def test_data_survives_switching_off(self):
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': True}}, format='json')
        wo = self.wo()
        self.deliver(wo)
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': False}}, format='json')
        self.assertEqual(Warranty.objects.filter(work_order=wo).count(), 2)
        self.assertEqual(len(self.client.get('/api/admin/warranties/').json()), 2)
        self.assertEqual(self.client.get(f'/api/admin/work-orders/{wo.id}/warranty/').status_code, 200)


class PublicLinksTests(Base):
    def test_sent_quotation_link_works_while_off(self):
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': True}}, format='json')
        q = self.client.post('/api/admin/quotations/', {'customer': self.customer.id, 'vehicle': self.vehicle.id}, format='json').data
        self.client.post(f"/api/admin/quotations/{q['id']}/lines/", {'kind': 'labor', 'description': 'فحص', 'unit_price': 50}, format='json')
        self.client.post(f"/api/admin/quotations/{q['id']}/send/")
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': False}}, format='json')
        anon = APIClient()
        self.assertEqual(anon.get(f"/api/quotations/{q['public_token']}/").status_code, 200)
        line = Quotation.objects.get(pk=q['id']).lines.first()
        res = anon.post(f"/api/quotations/{q['public_token']}/decide/",
                        {'decisions': [{'line': line.id, 'decision': 'approved'}]}, format='json')
        self.assertEqual(res.status_code, 200, res.data)

    def test_inspection_report_link_route_is_not_gated(self):
        self.assertEqual(APIClient().get('/api/inspections/nope/').status_code, 404)


class WorkflowTests(Base):
    def run_flow(self, with_review):
        c = self.client
        wo = c.post('/api/admin/work-orders/', {'customer': self.customer.id, 'vehicle': self.vehicle.id,
                                                'complaint': 'صوت', 'status': 'open'}, format='json')
        self.assertEqual(wo.status_code, 201, wo.data)
        wid = wo.data['id']
        r = c.post(f'/api/admin/work-orders/{wid}/items/', {'work_order': wid, 'description': 'أجرة', 'quantity': 1, 'unit_price': 200, 'warranty_days': 30}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        r = c.post(f'/api/admin/work-orders/{wid}/parts/', {'work_order': wid, 'part': self.part.id, 'quantity': 2}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(c.patch(f'/api/admin/work-orders/{wid}/', {'status': 'in_progress'}, format='json').status_code, 200)
        self.assertEqual(c.patch(f'/api/admin/work-orders/{wid}/', {'status': 'done'}, format='json').status_code, 200)
        if with_review:
            self.assertEqual(c.patch(f'/api/admin/work-orders/{wid}/', {'status': 'delivered'}, format='json').status_code, 400)
            self.assertEqual(c.post(f'/api/admin/work-orders/{wid}/quality/', {'result': 'pass'}, format='json').status_code, 201)
        r = c.post(f'/api/admin/work-orders/{wid}/invoice/', {}, format='json')
        self.assertIn(r.status_code, (200, 201), r.data)
        r = c.patch(f'/api/admin/work-orders/{wid}/', {'status': 'delivered'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        return wid

    def test_full_workflow_everything_off(self):
        wid = self.run_flow(False)
        self.assertEqual(Warranty.objects.count(), 0)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 8)
        self.assertEqual(WorkOrder.objects.get(pk=wid).invoices.count(), 1)

    def test_full_workflow_everything_on(self):
        set_all(True)
        wid = self.run_flow(True)
        self.assertEqual(Warranty.objects.filter(work_order_id=wid).count(), 2)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 8)


class StatsAuditAddonTests(Base):
    def test_both_off_by_default_and_switchable(self):
        f = flags()
        self.assertFalse(f['stats'])
        self.assertFalse(f['audit'])
        for key in ('stats', 'audit'):
            res = self.client.patch('/api/admin/addons/', {'addons': {key: True}}, format='json')
            self.assertTrue(res.data['addons'][key])

    def test_audit_keeps_recording_while_screen_is_off(self):
        self.assertFalse(flags()['audit'])
        before = AuditLog.objects.count()
        self.client.patch('/api/admin/addons/', {'addons': {'warranty': True}}, format='json')
        self.assertEqual(AuditLog.objects.count(), before + 1)
        self.assertEqual(AuditLog.objects.filter(action='addon_toggle').count(), 1)
