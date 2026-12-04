from datetime import timedelta

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.models import (Part, PartUsage, QualityReview, Warranty, WarrantyClaim, WorkOrder, WorkOrderItem)

U = get_user_model()


class Base(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.staff = U.objects.create_user('wstaff', password='x', is_staff=True)
        self.boss = U.objects.create_user('wboss', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.boss)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345633')
        self.part = Part.objects.create(code='W1', name_ar='طقم فرامل', cost_price=100, sale_price=200,
                                        stock_qty=10, warranty_days=90)

    def as_staff(self):
        self.client.force_authenticate(self.staff)

    def delivered(self, labor_days=30, part_qty=1, customer=None):
        wo = WorkOrder.objects.create(customer=customer or self.customer, status='in_progress')
        WorkOrderItem.objects.create(work_order=wo, description='تغيير فرامل', quantity=1, unit_price=100,
                                     warranty_days=labor_days)
        if part_qty:
            PartUsage.objects.create(work_order=wo, part=self.part, quantity=part_qty)
        QualityReview.objects.create(work_order=wo, result='pass')
        wo.status = 'done'
        wo.save()
        wo.status = 'delivered'
        wo.save()
        return wo

    def followup(self, origin, days_after=0):
        wo = WorkOrder.objects.create(customer=origin.customer, status='open', complaint='الفرامل بتصفر')
        WorkOrder.objects.filter(pk=wo.pk).update(opened_at=origin.opened_at + timedelta(days=days_after, seconds=5))
        wo.refresh_from_db()
        return wo


class WarrantyCreationTests(Base):
    def test_part_inherits_default_days(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        u = PartUsage.objects.create(work_order=wo, part=self.part, quantity=1)
        self.assertEqual(u.warranty_days, 90)

    def test_delivery_creates_warranties_with_dates(self):
        wo = self.delivered()
        ws = {w.description: w for w in wo.warranties.all()}
        self.assertEqual(set(ws), {'تغيير فرامل', 'طقم فرامل'})
        today = timezone.localdate()
        self.assertEqual(ws['تغيير فرامل'].start_date, today)
        self.assertEqual(ws['تغيير فرامل'].end_date, today + timedelta(days=30))
        self.assertEqual(ws['طقم فرامل'].end_date, today + timedelta(days=90))

    def test_no_warranty_when_zero_days_or_customer_supplied_or_not_delivered(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        WorkOrderItem.objects.create(work_order=wo, description='فحص', quantity=1, unit_price=10)
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=1, customer_supplied=True)
        wo.status = 'done'
        wo.save()
        self.assertEqual(wo.warranties.count(), 0)
        QualityReview.objects.create(work_order=wo, result='pass')
        wo.status = 'delivered'
        wo.save()
        self.assertEqual(wo.warranties.count(), 0)

    def test_saving_delivered_again_does_not_duplicate(self):
        wo = self.delivered()
        n = wo.warranties.count()
        wo.notes = 'x'
        wo.save()
        wo.create_warranties()
        self.assertEqual(wo.warranties.count(), n)

    def test_item_api_exposes_warranty_days(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/items/', {
            'work_order': wo.id, 'description': 'ضبط زوايا', 'quantity': 1, 'unit_price': 50, 'warranty_days': 14}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['warranty_days'], 14)

    def test_list_filters(self):
        wo = self.delivered()
        self.assertEqual(len(self.client.get('/api/admin/warranties/', {'work_order': wo.id}).data), 2)
        self.assertEqual(len(self.client.get('/api/admin/warranties/', {'active': '1'}).data), 2)
        Warranty.objects.filter(work_order=wo).update(end_date=timezone.localdate() - timedelta(days=1))
        self.assertEqual(len(self.client.get('/api/admin/warranties/', {'active': '1'}).data), 0)
        self.assertEqual(len(self.client.get('/api/admin/warranties/', {'active': '0'}).data), 2)

    def test_edit_end_date_admin_only_and_audited(self):
        w = self.delivered().warranties.first()
        new_end = str(timezone.localdate() + timedelta(days=200))
        self.as_staff()
        self.assertEqual(self.client.patch(f'/api/admin/warranties/{w.id}/', {'end_date': new_end}, format='json').status_code, 403)
        self.client.force_authenticate(self.boss)
        res = self.client.patch(f'/api/admin/warranties/{w.id}/', {'end_date': new_end}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action='warranty_update', object_id=w.id).exists())
        bad = self.client.patch(f'/api/admin/warranties/{w.id}/', {'end_date': '2000-01-01'}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.client.patch(f'/api/admin/warranties/{w.id}/', {'days': 999}, format='json').status_code, 200)
        w.refresh_from_db()
        self.assertNotEqual(w.days, 999)


class LinkTests(Base):
    def test_link_and_coverage(self):
        origin = self.delivered()
        wo = self.followup(origin, 5)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/link-origin/', {'origin': origin.id}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['status'], 'in_period')
        self.assertFalse(res.data['covered'])
        wo.refresh_from_db()
        self.assertEqual(wo.origin_work_order_id, origin.id)
        self.assertTrue(AuditLog.objects.filter(action='warranty_link').exists())
        data = self.client.get(f'/api/admin/work-orders/{wo.id}/').data
        self.assertEqual(data['origin_number'], origin.number)

    def test_expired_warranty_not_in_period(self):
        origin = self.delivered(labor_days=10, part_qty=0)
        wo = self.followup(origin, 40)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/link-origin/', {'origin': origin.id}, format='json')
        self.assertEqual(res.data['status'], 'not_covered')

    def test_no_warranty_recorded_message(self):
        origin = self.delivered(labor_days=0, part_qty=0)
        wo = self.followup(origin)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/link-origin/', {'origin': origin.id}, format='json')
        self.assertIn('ملوش ضمان', res.data['message'])

    def test_no_origin_status(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='open')
        self.assertEqual(self.client.get(f'/api/admin/work-orders/{wo.id}/warranty/').data['status'], 'no_origin')

    def test_link_validation(self):
        origin = self.delivered()
        wo = self.followup(origin)
        url = f'/api/admin/work-orders/{wo.id}/link-origin/'
        other = Customer.objects.create(name='تاني', phone='+201012345644')
        foreign = self.delivered(customer=other)
        self.assertEqual(self.client.post(url, {'origin': foreign.id}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'origin': wo.id}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'origin': 99999}, format='json').status_code, 400)
        notdelivered = WorkOrder.objects.create(customer=self.customer, status='open')
        self.assertEqual(self.client.post(url, {'origin': notdelivered.id}, format='json').status_code, 400)

    def test_origin_must_be_older(self):
        origin = self.delivered()
        wo = self.followup(origin, -1)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/link-origin/', {'origin': origin.id}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_staff_can_link_and_unlink(self):
        origin = self.delivered()
        wo = self.followup(origin)
        self.as_staff()
        url = f'/api/admin/work-orders/{wo.id}/link-origin/'
        self.assertEqual(self.client.post(url, {'origin': origin.id}, format='json').status_code, 200)
        self.assertEqual(self.client.post(url, {'origin': None}, format='json').status_code, 200)
        wo.refresh_from_db()
        self.assertIsNone(wo.origin_work_order_id)

    def test_origin_field_not_writable_through_patch(self):
        origin = self.delivered()
        wo = self.followup(origin)
        self.client.patch(f'/api/admin/work-orders/{wo.id}/', {'origin_work_order': origin.id}, format='json')
        wo.refresh_from_db()
        self.assertIsNone(wo.origin_work_order_id)


class ClaimTests(Base):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        super().setUp()
        self.origin = self.delivered()
        self.wo = self.followup(self.origin, 3)
        self.client.post(f'/api/admin/work-orders/{self.wo.id}/link-origin/', {'origin': self.origin.id}, format='json')
        self.w = self.origin.warranties.get(description='طقم فرامل')

    def claim(self, wo=None, w=None):
        return self.client.post(f'/api/admin/work-orders/{(wo or self.wo).id}/warranty-claims/',
                                {'warranty': (w or self.w).id, 'complaint': 'بتصفر'}, format='json')

    def test_create_claim_in_period(self):
        res = self.claim()
        self.assertEqual(res.status_code, 201, res.data)
        self.assertTrue(res.data['within_warranty'])
        self.assertEqual(res.data['decision'], 'pending')
        self.assertTrue(AuditLog.objects.filter(action='warranty_claim').exists())

    def test_claim_requires_origin_and_own_warranty(self):
        loose = WorkOrder.objects.create(customer=self.customer, status='open')
        self.assertEqual(self.claim(wo=loose).status_code, 400)
        other = self.delivered()
        self.assertEqual(self.claim(w=other.warranties.first()).status_code, 400)

    def test_duplicate_open_claim_refused_but_after_reject_allowed(self):
        c = self.claim().data
        self.assertEqual(self.claim().status_code, 400)
        self.client.post(f"/api/admin/warranty-claims/{c['id']}/decide/", {'decision': 'rejected', 'reason': 'سوء استخدام'}, format='json')
        self.assertEqual(self.claim().status_code, 201)

    def test_decide_accept_covers_work_order(self):
        c = self.claim().data
        res = self.client.post(f"/api/admin/warranty-claims/{c['id']}/decide/", {'decision': 'accepted'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['decision'], 'accepted')
        cov = self.client.get(f'/api/admin/work-orders/{self.wo.id}/warranty/').data
        self.assertTrue(cov['covered'])
        self.assertEqual(cov['status'], 'covered')
        self.assertTrue(self.client.get(f'/api/admin/work-orders/{self.wo.id}/').data['warranty_covered'])
        log = AuditLog.objects.filter(action='warranty_decision').latest('id')
        self.assertEqual(log.after['decision'], 'accepted')

    def test_reject_needs_reason(self):
        c = self.claim().data
        url = f"/api/admin/warranty-claims/{c['id']}/decide/"
        self.assertEqual(self.client.post(url, {'decision': 'rejected'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'decision': 'rejected', 'reason': '  '}, format='json').status_code, 400)
        res = self.client.post(url, {'decision': 'rejected', 'reason': 'تلف بسبب حادث'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['reason'], 'تلف بسبب حادث')
        self.assertFalse(self.client.get(f'/api/admin/work-orders/{self.wo.id}/warranty/').data['covered'])

    def test_accept_expired_needs_reason(self):
        WorkOrder.objects.filter(pk=self.wo.pk).update(opened_at=self.origin.opened_at + timedelta(days=200))
        c = self.claim()
        self.assertFalse(c.data['within_warranty'])
        url = f"/api/admin/warranty-claims/{c.data['id']}/decide/"
        self.assertEqual(self.client.post(url, {'decision': 'accepted'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'decision': 'accepted', 'reason': 'عميل مهم'}, format='json').status_code, 200)

    def test_invalid_decision_and_double_decision(self):
        c = self.claim().data
        url = f"/api/admin/warranty-claims/{c['id']}/decide/"
        self.assertEqual(self.client.post(url, {'decision': 'pending'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'decision': 'accepted'}, format='json').status_code, 200)
        self.assertEqual(self.client.post(url, {'decision': 'rejected', 'reason': 'x'}, format='json').status_code, 400)

    def test_staff_can_claim_but_not_decide(self):
        self.as_staff()
        c = self.claim()
        self.assertEqual(c.status_code, 201)
        res = self.client.post(f"/api/admin/warranty-claims/{c.data['id']}/decide/", {'decision': 'accepted'}, format='json')
        self.assertEqual(res.status_code, 403)
        self.assertEqual(self.client.get('/api/admin/warranty-claims/').status_code, 200)

    def test_cannot_unlink_with_claim(self):
        self.claim()
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/link-origin/', {'origin': None}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_claim_list_filter(self):
        c = self.claim().data
        self.assertEqual(len(self.client.get('/api/admin/warranty-claims/', {'decision': 'pending'}).data), 1)
        self.client.post(f"/api/admin/warranty-claims/{c['id']}/decide/", {'decision': 'accepted'}, format='json')
        self.assertEqual(len(self.client.get('/api/admin/warranty-claims/', {'decision': 'pending'}).data), 0)


class WorkflowTest(Base):
    def test_full_cycle(self):
        origin = self.delivered()
        wo = self.followup(origin, 10)
        self.client.post(f'/api/admin/work-orders/{wo.id}/link-origin/', {'origin': origin.id}, format='json')
        w = origin.warranties.get(description='تغيير فرامل')
        c = self.client.post(f'/api/admin/work-orders/{wo.id}/warranty-claims/', {'warranty': w.id}, format='json').data
        self.client.post(f"/api/admin/warranty-claims/{c['id']}/decide/", {'decision': 'accepted', 'reason': 'عيب تركيب'}, format='json')
        cov = self.client.get(f'/api/admin/work-orders/{wo.id}/warranty/').data
        self.assertEqual(cov['status'], 'covered')
        actions = set(AuditLog.objects.values_list('action', flat=True))
        self.assertTrue({'warranty_link', 'warranty_claim', 'warranty_decision'} <= actions)
