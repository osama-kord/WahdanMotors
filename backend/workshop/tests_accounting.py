from datetime import timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.models import (Expense, ExpenseCategory, Invoice, InvoiceLine, Part, PartUsage, PurchaseInvoice,
                             StockMovement, Supplier, WorkOrder, WorkOrderItem)

U = get_user_model()


class Base(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.staff = U.objects.create_user('astaff', password='x', is_staff=True)
        self.boss = U.objects.create_user('aboss', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.boss)
        self.customer = Customer.objects.create(name='عميل', phone='+201012345622')
        self.part = Part.objects.create(code='P1', name_ar='فلتر', cost_price=Decimal('100'),
                                        sale_price=Decimal('150'), stock_qty=10)
        self.cat = ExpenseCategory.objects.get_or_create(name='TEST إيجار')[0]
        self.sup = Supplier.objects.create(name='TEST مورد')

    def as_staff(self):
        self.client.force_authenticate(self.staff)

    def purchase(self, qty=5, cost='80', receive=False):
        res = self.client.post('/api/admin/purchases/', {
            'supplier': self.sup.id, 'supplier_ref': 'A1',
            'lines': [{'part': self.part.id, 'quantity': qty, 'unit_cost': cost}]}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        if receive:
            r = self.client.post(f"/api/admin/purchases/{res.data['id']}/receive/")
            self.assertEqual(r.status_code, 200, r.data)
            return r.data
        return res.data


class ExpenseTests(Base):
    def test_default_categories_exist(self):
        self.assertTrue(ExpenseCategory.objects.filter(name='إيجار').exists())

    def test_staff_can_create_but_not_read_or_edit(self):
        self.as_staff()
        res = self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '50'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(self.client.get('/api/admin/expenses/').status_code, 403)
        self.assertEqual(self.client.patch(f"/api/admin/expenses/{res.data['id']}/", {'amount': '1'}, format='json').status_code, 403)
        self.assertEqual(self.client.delete(f"/api/admin/expenses/{res.data['id']}/").status_code, 403)
        self.assertEqual(self.client.get('/api/admin/expense-categories/').status_code, 200)
        self.assertEqual(self.client.post('/api/admin/expense-categories/', {'name': 'x'}, format='json').status_code, 403)

    def test_amount_must_be_positive_and_audited_edit_delete(self):
        bad = self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '0'}, format='json')
        self.assertEqual(bad.status_code, 400)
        res = self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '75', 'method': 'card'}, format='json')
        self.assertEqual(res.status_code, 201)
        eid = res.data['id']
        self.assertTrue(AuditLog.objects.filter(action='expense_save', object_id=eid).exists())
        self.client.patch(f'/api/admin/expenses/{eid}/', {'amount': '80'}, format='json')
        log = AuditLog.objects.filter(action='expense_save').latest('id')
        self.assertEqual(log.before['amount'], '75.00')
        self.assertEqual(log.after['amount'], '80.00')
        self.assertEqual(self.client.delete(f'/api/admin/expenses/{eid}/').status_code, 204)
        self.assertTrue(AuditLog.objects.filter(action='delete', object_type='expense').exists())

    def test_category_delete_blocked_when_used_and_inactive_refused(self):
        self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '5'}, format='json')
        self.assertEqual(self.client.delete(f'/api/admin/expense-categories/{self.cat.id}/').status_code, 400)
        self.client.patch(f'/api/admin/expense-categories/{self.cat.id}/', {'is_active': False}, format='json')
        res = self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '5'}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_duplicate_category_refused(self):
        res = self.client.post('/api/admin/expense-categories/', {'name': ' TEST إيجار '}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_cancelled_work_order_refused_for_linked_expense(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='open')
        wo.status = 'cancelled'
        wo.save()
        res = self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '5', 'work_order': wo.id}, format='json')
        self.assertEqual(res.status_code, 400)


class SupplierTests(Base):
    def test_admin_only(self):
        self.as_staff()
        self.assertEqual(self.client.get('/api/admin/suppliers/').status_code, 403)
        self.assertEqual(self.client.get('/api/admin/purchases/').status_code, 403)

    def test_create_duplicate_and_audit(self):
        res = self.client.post('/api/admin/suppliers/', {'name': 'مورد جديد', 'phone': '010'}, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['balance'], '0.00')
        self.assertTrue(AuditLog.objects.filter(action='supplier_save').exists())
        dup = self.client.post('/api/admin/suppliers/', {'name': 'مورد جديد'}, format='json')
        self.assertEqual(dup.status_code, 400)

    def test_delete_blocked_with_purchases(self):
        self.purchase()
        self.assertEqual(self.client.delete(f'/api/admin/suppliers/{self.sup.id}/').status_code, 400)
        s2 = Supplier.objects.create(name='فاضي')
        self.assertEqual(self.client.delete(f'/api/admin/suppliers/{s2.id}/').status_code, 204)


class PurchaseTests(Base):
    def test_draft_does_not_touch_stock(self):
        self.purchase()
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)

    def test_receive_updates_stock_cost_movement_audit(self):
        p = self.purchase(qty=10, cost='80', receive=True)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 20)
        self.assertEqual(self.part.cost_price, Decimal('90.00'))  # متوسط مرجّح (10x100 + 10x80)/20
        self.assertEqual(p['status'], 'received')
        self.assertEqual(p['total'], '800.00')
        self.assertEqual(p['balance'], '800.00')
        mv = StockMovement.objects.get(purchase_id=p['id'])
        self.assertEqual((mv.kind, mv.quantity), ('in', 10))
        self.assertTrue(AuditLog.objects.filter(action='purchase_receive').exists())

    def test_receive_twice_refused_and_no_double_stock(self):
        p = self.purchase(receive=True)
        again = self.client.post(f"/api/admin/purchases/{p['id']}/receive/")
        self.assertEqual(again.status_code, 400)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 15)

    def test_received_is_locked(self):
        p = self.purchase(receive=True)
        self.assertEqual(self.client.patch(f"/api/admin/purchases/{p['id']}/", {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(f"/api/admin/purchases/{p['id']}/").status_code, 400)
        self.assertEqual(self.client.post(f"/api/admin/purchases/{p['id']}/cancel/").status_code, 400)

    def test_draft_edit_cancel_delete(self):
        p = self.purchase()
        res = self.client.patch(f"/api/admin/purchases/{p['id']}/", {
            'lines': [{'part': self.part.id, 'quantity': 2, 'unit_cost': '10'}]}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['total'], '20.00')
        self.assertEqual(self.client.post(f"/api/admin/purchases/{p['id']}/cancel/").status_code, 200)
        self.assertEqual(self.client.post(f"/api/admin/purchases/{p['id']}/receive/").status_code, 400)
        p2 = self.purchase()
        self.assertEqual(self.client.delete(f"/api/admin/purchases/{p2['id']}/").status_code, 204)

    def test_empty_and_bad_lines_refused(self):
        res = self.client.post('/api/admin/purchases/', {'supplier': self.sup.id, 'lines': []}, format='json')
        self.assertEqual(res.status_code, 400)
        res = self.client.post('/api/admin/purchases/', {'supplier': self.sup.id, 'lines': [
            {'part': self.part.id, 'quantity': 0, 'unit_cost': '5'}]}, format='json')
        self.assertEqual(res.status_code, 400)
        res = self.client.post('/api/admin/purchases/', {'supplier': self.sup.id, 'lines': [
            {'part': self.part.id, 'quantity': 1, 'unit_cost': '-5'}]}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_payments_balance_and_overpay(self):
        p = self.purchase(qty=5, cost='100', receive=True)  # 500
        pid = p['id']
        self.assertEqual(self.client.post(f'/api/admin/purchases/{pid}/pay/', {'amount': '600'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(f'/api/admin/purchases/{pid}/pay/', {'amount': '-5'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(f'/api/admin/purchases/{pid}/pay/', {'amount': '200', 'method': 'bad'}, format='json').status_code, 400)
        res = self.client.post(f'/api/admin/purchases/{pid}/pay/', {'amount': '200', 'method': 'transfer'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['balance'], '300.00')
        self.assertEqual(self.client.get(f'/api/admin/suppliers/{self.sup.id}/').data['balance'], '300.00')
        full = self.client.post(f'/api/admin/purchases/{pid}/pay/')
        self.assertEqual(full.data['balance'], '0.00')
        self.assertEqual(self.client.post(f'/api/admin/purchases/{pid}/pay/', {'amount': '1'}, format='json').status_code, 400)
        self.assertEqual(AuditLog.objects.filter(action='supplier_payment').count(), 2)

    def test_pay_draft_refused(self):
        p = self.purchase()
        self.assertEqual(self.client.post(f"/api/admin/purchases/{p['id']}/pay/", {'amount': '5'}, format='json').status_code, 400)

    def test_return_reduces_stock_and_balance(self):
        p = self.purchase(qty=5, cost='100', receive=True)
        line = p['lines'][0]['id']
        res = self.client.post(f"/api/admin/purchases/{p['id']}/return/", {'line': line, 'quantity': 2, 'reason': 'عيب'}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['balance'], '300.00')
        self.assertEqual(res.data['returned_total'], '200.00')
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 13)
        self.assertTrue(StockMovement.objects.filter(purchase_id=p['id'], kind='out', quantity=2).exists())
        self.assertTrue(AuditLog.objects.filter(action='supplier_return').exists())

    def test_return_limits(self):
        p = self.purchase(qty=5, cost='100', receive=True)
        line = p['lines'][0]['id']
        url = f"/api/admin/purchases/{p['id']}/return/"
        self.assertEqual(self.client.post(url, {'line': line, 'quantity': 6}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'line': line, 'quantity': 0}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'line': 99999, 'quantity': 1}, format='json').status_code, 400)
        self.assertEqual(self.client.post(url, {'line': line, 'quantity': 4}, format='json').status_code, 200)
        self.assertEqual(self.client.post(url, {'line': line, 'quantity': 2}, format='json').status_code, 400)

    def test_return_more_than_stock_refused(self):
        p = self.purchase(qty=5, cost='100', receive=True)
        Part.objects.filter(pk=self.part.pk).update(stock_qty=1)
        res = self.client.post(f"/api/admin/purchases/{p['id']}/return/", {'line': p['lines'][0]['id'], 'quantity': 3}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_numbers_unique_prefixed(self):
        a, b = self.purchase(), self.purchase()
        self.assertTrue(a['number'].startswith('PUR-'))
        self.assertNotEqual(a['number'], b['number'])


class CustomerSuppliedTests(Base):
    def test_customer_part_does_not_touch_stock_or_cost(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/', {
            'work_order': wo.id, 'part': self.part.id, 'quantity': 3, 'unit_price': '0',
            'customer_supplied': True}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)
        self.assertFalse(StockMovement.objects.filter(work_order=wo).exists())
        self.assertEqual(PartUsage.objects.get().cost_total, Decimal('0.00'))
        self.assertTrue(res.data['customer_supplied'])
        self.assertTrue(AuditLog.objects.filter(action='stock_change', after__kind='customer_supplied').exists())

    def test_customer_part_allowed_even_when_stock_is_low(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/', {
            'work_order': wo.id, 'part': self.part.id, 'quantity': 50, 'customer_supplied': True}, format='json')
        self.assertEqual(res.status_code, 201, res.data)

    def test_workshop_part_still_deducts(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/', {
            'work_order': wo.id, 'part': self.part.id, 'quantity': 2}, format='json')
        self.assertEqual(res.status_code, 201)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 8)
        self.assertEqual(PartUsage.objects.get().unit_cost, Decimal('100.00'))

    def test_delete_customer_part_does_not_return_stock(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=2, customer_supplied=True)
        u = PartUsage.objects.get()
        res = self.client.delete(f'/api/admin/work-orders/{wo.id}/parts/{u.id}/')
        self.assertEqual(res.status_code, 204)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)

    def test_cancel_wo_does_not_restore_customer_part(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=2, customer_supplied=True)
        wo.status = 'cancelled'
        wo.save()
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 10)


class ReportTests(Base):
    def closed_wo(self, labor='1000', part_qty=2):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        WorkOrderItem.objects.create(work_order=wo, description='أجرة', quantity=1, unit_price=Decimal(labor))
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=part_qty)  # بيع 150 وتكلفة 100
        wo.status = 'done'
        wo.save()
        return wo

    def test_work_order_profit_with_linked_expense(self):
        wo = self.closed_wo()
        self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '60', 'work_order': wo.id}, format='json')
        res = self.client.get(f'/api/admin/work-orders/{wo.id}/profit/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['revenue'], '1300.00')       # 1000 + 2x150
        self.assertEqual(res.data['parts_cost'], '200.00')
        self.assertEqual(res.data['linked_expenses'], '60.00')
        self.assertEqual(res.data['net_profit'], '1040.00')

    def test_cost_snapshot_survives_price_change(self):
        wo = self.closed_wo()
        Part.objects.filter(pk=self.part.pk).update(cost_price=Decimal('500'))
        self.assertEqual(self.client.get(f'/api/admin/work-orders/{wo.id}/profit/').data['parts_cost'], '200.00')

    def test_customer_part_adds_no_cost_in_profit(self):
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        WorkOrderItem.objects.create(work_order=wo, description='تركيب', quantity=1, unit_price=Decimal('200'))
        PartUsage.objects.create(work_order=wo, part=self.part, quantity=1, customer_supplied=True)
        wo.status = 'done'
        wo.save()
        d = self.client.get(f'/api/admin/work-orders/{wo.id}/profit/').data
        self.assertEqual((d['revenue'], d['parts_cost'], d['net_profit']), ('200.00', '0.00', '200.00'))

    def test_report_splits_revenue_invoiced_collected_receivables(self):
        wo = self.closed_wo()
        inv = Invoice.objects.create(customer=self.customer, work_order=wo, status='sent')
        InvoiceLine.objects.create(invoice=inv, description='x', quantity=1, unit_price=Decimal('1000'))
        self.client.post(f'/api/admin/invoices/{inv.id}/pay/', {'amount': '400', 'method': 'card'}, format='json')
        self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '100'}, format='json')
        self.client.post('/api/admin/expenses/', {'category': self.cat.id, 'amount': '50', 'work_order': wo.id}, format='json')
        d = self.client.get('/api/admin/accounting/report/').data
        self.assertEqual(d['revenue'], '1300.00')
        self.assertEqual(d['invoiced'], '1000.00')
        self.assertEqual(d['collected'], '400.00')
        self.assertEqual(d['receivables'], '600.00')
        self.assertEqual(d['parts_cost'], '200.00')
        self.assertEqual(d['expenses_total'], '150.00')
        self.assertEqual(d['expenses_linked'], '50.00')
        self.assertEqual(d['expenses_general'], '100.00')
        self.assertEqual(d['net_profit'], '950.00')  # 1300 - 200 - 150
        self.assertEqual(d['collected_by_method'][0]['method'], 'card')
        self.assertEqual(d['cash_net'], '250.00')
        self.assertEqual(len(d['rows']), 1)
        today = timezone.localdate().isoformat()
        self.assertEqual(d['rows'][0]['period'], today)

    def test_payment_reversal_reduces_collected(self):
        inv = Invoice.objects.create(customer=self.customer, status='sent')
        InvoiceLine.objects.create(invoice=inv, description='x', quantity=1, unit_price=Decimal('300'))
        self.client.post(f'/api/admin/invoices/{inv.id}/pay/', {'amount': '300'}, format='json')
        pay = inv.payments.first()
        self.client.post(f'/api/admin/invoices/{inv.id}/payments/{pay.id}/reverse/', {}, format='json')
        d = self.client.get('/api/admin/accounting/report/').data
        self.assertEqual(d['collected'], '0.00')
        self.assertEqual(d['receivables'], '300.00')

    def test_monthly_granularity_and_month_param(self):
        self.closed_wo()
        m = timezone.localdate().strftime('%Y-%m')
        d = self.client.get('/api/admin/accounting/report/', {'month': m}).data
        self.assertEqual(d['revenue'], '1300.00')
        d2 = self.client.get('/api/admin/accounting/report/', {'granularity': 'month'}).data
        self.assertEqual(d2['rows'][0]['period'], m)
        self.assertEqual(self.client.get('/api/admin/accounting/report/', {'month': 'bad'}).status_code, 400)
        self.assertEqual(self.client.get('/api/admin/accounting/report/', {'granularity': 'year'}).status_code, 400)

    def test_date_range_excludes_other_days(self):
        self.closed_wo()
        old = (timezone.localdate() - timedelta(days=60)).isoformat()
        d = self.client.get('/api/admin/accounting/report/', {'from': old, 'to': old}).data
        self.assertEqual(d['revenue'], '0.00')
        self.assertEqual(self.client.get('/api/admin/accounting/report/', {'from': '2026-12-10', 'to': '2026-12-01'}).status_code, 400)

    def test_supplier_figures_in_report(self):
        p = self.purchase(qty=5, cost='100', receive=True)
        self.client.post(f"/api/admin/purchases/{p['id']}/pay/", {'amount': '200'}, format='json')
        d = self.client.get('/api/admin/accounting/report/').data
        self.assertEqual(d['purchases_received'], '500.00')
        self.assertEqual(d['supplier_payments'], '200.00')
        self.assertEqual(d['supplier_balance_owed'], '300.00')

    def test_reports_admin_only(self):
        self.as_staff()
        for url in ('/api/admin/accounting/report/', '/api/admin/accounting/work-orders/', '/api/admin/work-orders/1/profit/'):
            self.assertEqual(self.client.get(url).status_code, 403, url)

    def test_profit_list(self):
        wo = self.closed_wo()
        d = self.client.get('/api/admin/accounting/work-orders/').data
        self.assertEqual(d['orders'][0]['number'], wo.number)
        self.assertEqual(d['net_profit_total'], '1100.00')


class WorkflowTest(Base):
    def test_full_cycle(self):
        # شراء ← استلام ← دفع جزئي ← صرف على أمر شغل ← إقفال وفاتورة وتحصيل ← مصروف ← تقرير
        p = self.purchase(qty=10, cost='60', receive=True)  # المخزن 20، التكلفة (10x100+10x60)/20=80
        self.client.post(f"/api/admin/purchases/{p['id']}/pay/", {'amount': '300'}, format='json')
        wo = WorkOrder.objects.create(customer=self.customer, status='in_progress')
        WorkOrderItem.objects.create(work_order=wo, description='أجرة', quantity=1, unit_price=Decimal('500'))
        self.client.post(f'/api/admin/work-orders/{wo.id}/parts/', {'work_order': wo.id, 'part': self.part.id, 'quantity': 2}, format='json')
        wo.refresh_from_db()
        wo.status = 'done'
        wo.save()
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 18)
        prof = self.client.get(f'/api/admin/work-orders/{wo.id}/profit/').data
        self.assertEqual(prof['parts_cost'], '160.00')
        self.assertEqual(prof['net_profit'], '640.00')  # 500 + 300 - 160
        d = self.client.get('/api/admin/accounting/report/').data
        self.assertEqual(d['supplier_balance_owed'], '300.00')
        self.assertEqual(d['gross_profit'], '640.00')
