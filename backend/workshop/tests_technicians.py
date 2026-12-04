from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.models import QualityReview, Technician, WorkOrder, WorkTask

U = get_user_model()


class Base(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.staff = U.objects.create_user('tstaff', password='x', is_staff=True)
        self.boss = U.objects.create_user('tboss', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.boss)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345611')
        self.wo = WorkOrder.objects.create(customer=self.customer, complaint='x', status='in_progress')
        self.a = Technician.objects.create(name='أحمد')
        self.b = Technician.objects.create(name='كريم')

    def as_staff(self):
        self.client.force_authenticate(self.staff)

    def task(self, **extra):
        body = {'title': 'تغيير زيت', 'assignees': [self.a.id], **extra}
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/tasks/', body, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return res.data


class TechnicianTests(Base):
    def test_admin_creates_and_audits(self):
        res = self.client.post('/api/admin/technicians/', {'name': 'سامح', 'specialty': 'ac', 'phone': '0100'}, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['specialty_label'], 'تكييف')
        self.assertTrue(AuditLog.objects.filter(action='technician_save').exists())

    def test_staff_can_read_but_not_write(self):
        self.as_staff()
        self.assertEqual(self.client.get('/api/admin/technicians/').status_code, 200)
        self.assertEqual(self.client.post('/api/admin/technicians/', {'name': 'x'}, format='json').status_code, 403)
        self.assertEqual(self.client.patch(f'/api/admin/technicians/{self.a.id}/', {'status': 'inactive'}, format='json').status_code, 403)

    def test_duplicate_name_refused(self):
        res = self.client.post('/api/admin/technicians/', {'name': ' أحمد '}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_status_change_audited(self):
        res = self.client.patch(f'/api/admin/technicians/{self.a.id}/', {'status': 'on_leave'}, format='json')
        self.assertEqual(res.status_code, 200)
        log = AuditLog.objects.filter(action='technician_save').latest('id')
        self.assertEqual(log.before['status'], 'active')

    def test_delete_blocked_when_used_allowed_when_free(self):
        self.task()
        self.assertEqual(self.client.delete(f'/api/admin/technicians/{self.a.id}/').status_code, 400)
        self.assertEqual(self.client.delete(f'/api/admin/technicians/{self.b.id}/').status_code, 204)
        self.assertTrue(AuditLog.objects.filter(action='delete', object_type='technician').exists())

    def test_requires_login(self):
        self.client.force_authenticate(None)
        self.assertIn(self.client.get('/api/admin/technicians/').status_code, (401, 403))


class TaskTests(Base):
    def test_create_with_two_assignees_and_responsible(self):
        t = self.task(assignees=[self.a.id, self.b.id], responsible=self.b.id)
        self.assertEqual(t['responsible_name'], 'كريم')
        self.assertEqual(len(t['assignee_list']), 2)
        self.assertTrue(AuditLog.objects.filter(action='task_create').exists())

    def test_first_assignee_becomes_responsible_by_default(self):
        t = self.task(assignees=[self.a.id, self.b.id])
        self.assertEqual(t['responsible'], self.a.id)

    def test_responsible_outside_assignees_is_added(self):
        t = self.task(assignees=[self.a.id], responsible=self.b.id)
        self.assertEqual(len(t['assignee_list']), 2)

    def test_inactive_technician_cannot_be_assigned(self):
        self.b.status = 'on_leave'
        self.b.save()
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/tasks/', {'title': 't', 'assignees': [self.b.id]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_no_tasks_on_delivered_order(self):
        WorkOrder.objects.filter(pk=self.wo.pk).update(status='delivered')
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/tasks/', {'title': 't'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_title_required(self):
        res = self.client.post(f'/api/admin/work-orders/{self.wo.id}/tasks/', {'title': '  '}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_start_and_finish_record_times(self):
        t = self.task()
        res = self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': 'in_progress'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertIsNotNone(res.data['started_at'])
        res = self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': 'done'}, format='json')
        self.assertIsNotNone(res.data['finished_at'])
        self.assertIsNotNone(res.data['duration_minutes'])
        self.assertEqual(AuditLog.objects.filter(action='task_status').count(), 2)

    def test_cannot_skip_or_start_without_responsible(self):
        t = self.task(assignees=[])
        self.assertEqual(self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': 'in_progress'}, format='json').status_code, 400)
        t2 = self.task()
        self.assertEqual(self.client.post(f'/api/admin/tasks/{t2["id"]}/status/', {'status': 'done'}, format='json').status_code, 400)

    def test_reopen_done_task_admin_only(self):
        t = self.task()
        for s in ('in_progress', 'done'):
            self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': s}, format='json')
        self.as_staff()
        self.assertEqual(self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': 'in_progress'}, format='json').status_code, 403)
        self.client.force_authenticate(self.boss)
        self.assertEqual(self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': 'in_progress'}, format='json').status_code, 200)

    def test_reassign_is_audited_and_locked_after_done(self):
        t = self.task()
        res = self.client.patch(f'/api/admin/tasks/{t["id"]}/', {'assignees': [self.b.id], 'responsible': self.b.id}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(AuditLog.objects.filter(action='task_assign').count(), 1)
        for s in ('in_progress', 'done'):
            self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': s}, format='json')
        self.assertEqual(self.client.patch(f'/api/admin/tasks/{t["id"]}/', {'title': 'x'}, format='json').status_code, 400)

    def test_overdue_filter_and_flag(self):
        late = self.task(title='متأخرة', due_at=(timezone.now() - timedelta(hours=2)).isoformat())
        self.task(title='في الميعاد', due_at=(timezone.now() + timedelta(hours=2)).isoformat())
        res = self.client.get('/api/admin/tasks/?overdue=1')
        self.assertEqual([r['id'] for r in res.data], [late['id']])
        self.assertTrue(res.data[0]['is_overdue'])
        done = self.client.get('/api/admin/tasks/?technician=%d' % self.a.id)
        self.assertEqual(len(done.data), 2)

    def test_delete_admin_only_and_audited(self):
        t = self.task()
        self.as_staff()
        self.assertEqual(self.client.delete(f'/api/admin/tasks/{t["id"]}/').status_code, 403)
        self.client.force_authenticate(self.boss)
        self.assertEqual(self.client.delete(f'/api/admin/tasks/{t["id"]}/').status_code, 204)
        self.assertTrue(AuditLog.objects.filter(action='delete', object_type='worktask').exists())

    def test_work_order_summary(self):
        self.task(due_at=(timezone.now() - timedelta(hours=1)).isoformat())
        res = self.client.get(f'/api/admin/work-orders/{self.wo.id}/')
        self.assertEqual(res.data['tasks'], {'total': 1, 'open': 1, 'done': 0, 'overdue': 1})


class QualityTests(Base):
    def url(self):
        return f'/api/admin/work-orders/{self.wo.id}/quality/'

    def deliver(self):
        return self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'delivered'}, format='json')

    def to_done(self):
        return self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'status': 'done'}, format='json')

    def test_delivery_needs_pass_review(self):
        self.to_done()
        res = self.deliver()
        self.assertEqual(res.status_code, 400)
        self.assertIn('مراجعة جودة', str(res.data))
        self.assertEqual(self.client.post(self.url(), {'result': 'pass'}, format='json').status_code, 201)
        self.assertEqual(self.deliver().status_code, 200)
        self.assertTrue(AuditLog.objects.filter(action='quality_review').exists())

    def test_latest_review_counts(self):
        self.client.post(self.url(), {'result': 'pass'}, format='json')
        self.client.post(self.url(), {'result': 'fail', 'notes': 'تسريب'}, format='json')
        self.to_done()
        self.assertEqual(self.deliver().status_code, 400)
        res = self.client.get(f'/api/admin/work-orders/{self.wo.id}/')
        self.assertEqual(res.data['quality']['result'], 'fail')

    def test_fail_needs_reason(self):
        self.assertEqual(self.client.post(self.url(), {'result': 'fail'}, format='json').status_code, 400)

    def test_pass_blocked_with_open_tasks_and_done_blocked_too(self):
        t = self.task()
        self.assertEqual(self.client.post(self.url(), {'result': 'pass'}, format='json').status_code, 400)
        self.assertEqual(self.to_done().status_code, 400)
        for s in ('in_progress', 'done'):
            self.client.post(f'/api/admin/tasks/{t["id"]}/status/', {'status': s}, format='json')
        self.assertEqual(self.to_done().status_code, 200)

    def test_staff_can_review_list_and_closed_order_refused(self):
        self.as_staff()
        self.assertEqual(self.client.post(self.url(), {'result': 'pass'}, format='json').status_code, 201)
        self.assertEqual(len(self.client.get(self.url()).data), 1)
        WorkOrder.objects.filter(pk=self.wo.pk).update(status='delivered')
        self.assertEqual(self.client.post(self.url(), {'result': 'pass'}, format='json').status_code, 400)


class ProductivityTests(Base):
    def test_numbers_per_technician(self):
        now = timezone.now()
        WorkTask.objects.create(work_order=self.wo, title='1', responsible=self.a, status='done',
                                started_at=now - timedelta(minutes=90), finished_at=now - timedelta(minutes=30),
                                due_at=now)
        WorkTask.objects.create(work_order=self.wo, title='2', responsible=self.a, status='done',
                                started_at=now - timedelta(minutes=50), finished_at=now - timedelta(minutes=10),
                                due_at=now - timedelta(minutes=40))
        t3 = WorkTask.objects.create(work_order=self.wo, title='3', responsible=self.a, status='pending',
                                     due_at=now - timedelta(hours=1))
        for t in WorkTask.objects.all():
            t.assignees.add(self.a)
        res = self.client.get('/api/admin/technicians/productivity/')
        self.assertEqual(res.status_code, 200)
        row = next(r for r in res.data['technicians'] if r['id'] == self.a.id)
        self.assertEqual(row['tasks_done'], 2)
        self.assertEqual(row['total_minutes'], 100)
        self.assertEqual(row['avg_minutes'], 50)
        self.assertEqual((row['on_time'], row['late'], row['on_time_pct']), (1, 1, 50))
        self.assertEqual(row['overdue_tasks'], 1)
        self.assertEqual(res.data['overdue_total'], 1)
        other = next(r for r in res.data['technicians'] if r['id'] == self.b.id)
        self.assertEqual(other['tasks_done'], 0)
        self.assertIsNone(other['avg_minutes'])

    def test_period_filter_and_admin_only(self):
        self.as_staff()
        self.assertEqual(self.client.get('/api/admin/technicians/productivity/').status_code, 403)
        self.client.force_authenticate(self.boss)
        self.assertEqual(self.client.get('/api/admin/technicians/productivity/?from=2026-12-10&to=2026-12-01').status_code, 400)


class LegacyTechnicianLinkTests(Base):
    def test_work_order_ref_syncs_text(self):
        res = self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'technician_ref': self.b.id}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['technician'], 'كريم')
        self.assertEqual(res.data['technician_name'], 'كريم')

    def test_legacy_text_still_works(self):
        res = self.client.patch(f'/api/admin/work-orders/{self.wo.id}/', {'technician': 'م. أحمد'}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['technician'], 'م. أحمد')


class BackfillMigrationTests(TransactionTestCase):
    def test_text_names_become_records_and_text_is_kept(self):
        ex = MigrationExecutor(connection)
        ex.migrate([('workshop', '0016_technicians_tasks_quality')])
        old = ex.loader.project_state([('workshop', '0016_technicians_tasks_quality')]).apps
        C = old.get_model('customers', 'Customer')
        W = old.get_model('workshop', 'WorkOrder')
        c = C.objects.create(name='ع', phone='+201000000001')
        W.objects.create(customer=c, technician='م. أحمد', number='WO-9001')
        W.objects.create(customer=c, technician='م. أحمد', number='WO-9002')
        W.objects.create(customer=c, technician='', number='WO-9003')
        ex = MigrationExecutor(connection)
        ex.migrate([('workshop', '0017_backfill_technicians')])
        new = ex.loader.project_state([('workshop', '0017_backfill_technicians')]).apps
        T = new.get_model('workshop', 'Technician')
        W2 = new.get_model('workshop', 'WorkOrder')
        self.assertEqual(T.objects.filter(name='م. أحمد').count(), 1)
        a, b, e = (W2.objects.get(number=n) for n in ('WO-9001', 'WO-9002', 'WO-9003'))
        self.assertEqual(a.technician_ref_id, b.technician_ref_id)
        self.assertEqual(a.technician, 'م. أحمد')
        self.assertIsNone(e.technician_ref_id)
