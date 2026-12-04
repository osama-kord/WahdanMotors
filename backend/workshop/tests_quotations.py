from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from audit.models import AuditLog
from customers.models import Customer
from workshop.models import (Invoice, Part, PartUsage, Quotation, QuotationLine, Vehicle,
                             WorkOrder, WorkOrderItem)

U = get_user_model()


class QuoteBase(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.staff = U.objects.create_user('qstaff', password='x', is_staff=True)
        self.boss = U.objects.create_user('qboss', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.staff)
        self.customer = Customer.objects.create(name='عميل المقايسة', phone='+201012345611')
        self.other = Customer.objects.create(name='عميل تاني', phone='+201012345622')
        self.vehicle = Vehicle.objects.create(customer=self.customer, make='نيسان', model='صني')
        self.part = Part.objects.create(code='Q-PAD', name_ar='طقم فرامل', stock_qty=5,
                                        sale_price=400, cost_price=250)

    def make_quote(self, **extra):
        res = self.client.post('/api/admin/quotations/', {
            'customer': self.customer.id, 'vehicle': self.vehicle.id, **extra}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return res.data

    def add_line(self, qid, **data):
        res = self.client.post(f'/api/admin/quotations/{qid}/lines/', data, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return res.data

    def full_quote(self):
        q = self.make_quote()
        labor = self.add_line(q['id'], kind='labor', description='تغيير تيل', quantity=2, unit_price=100)
        part = self.add_line(q['id'], kind='part', part=self.part.id, quantity=1)
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/send/").status_code, 200)
        return q['id'], labor['id'], part['id']

    def decide(self, qid, lid, decision, channel='phone', note=''):
        return self.client.post(f'/api/admin/quotations/{qid}/lines/{lid}/decision/',
                                {'decision': decision, 'channel': channel, 'note': note}, format='json')


class QuotationBuildTests(QuoteBase):
    def test_totals_split_labour_from_parts_and_part_price_defaults_to_sale_price(self):
        q = self.make_quote()
        self.add_line(q['id'], kind='labor', description='تغيير تيل', quantity=2, unit_price=100)
        part = self.add_line(q['id'], kind='part', part=self.part.id, quantity=2)
        self.assertEqual(Decimal(part['unit_price']), Decimal('400'))
        data = self.client.get(f"/api/admin/quotations/{q['id']}/").data
        self.assertEqual(Decimal(data['labor_total']), Decimal('200'))
        self.assertEqual(Decimal(data['parts_total']), Decimal('800'))
        self.assertEqual(Decimal(data['total']), Decimal('1000'))
        self.assertEqual(data['number'], 'QT-0001')
        self.assertEqual(data['status'], 'draft')

    def test_line_validation(self):
        q = self.make_quote()
        url = f"/api/admin/quotations/{q['id']}/lines/"
        bad = [
            {'kind': 'part', 'quantity': 1},                                    # no part
            {'kind': 'part', 'part': self.part.id, 'quantity': 1.5},            # fractional parts
            {'kind': 'labor', 'description': 'x', 'unit_price': -5},            # negative
            {'kind': 'labor', 'description': 'x', 'quantity': 0},               # zero qty
            {'kind': 'labor', 'description': ''},                               # no description
        ]
        for payload in bad:
            self.assertEqual(self.client.post(url, payload, format='json').status_code, 400, payload)
        self.assertEqual(QuotationLine.objects.count(), 0)

    def test_customer_vehicle_and_work_order_must_belong_together(self):
        res = self.client.post('/api/admin/quotations/',
                               {'customer': self.other.id, 'vehicle': self.vehicle.id}, format='json')
        self.assertEqual(res.status_code, 400)
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle)
        res = self.client.post('/api/admin/quotations/',
                               {'customer': self.other.id, 'work_order': wo.id}, format='json')
        self.assertEqual(res.status_code, 400)
        # from a work order alone, the customer and car are filled in
        res = self.client.post('/api/admin/quotations/', {'work_order': wo.id}, format='json')
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.data['customer'], self.customer.id)
        self.assertEqual(res.data['vehicle'], self.vehicle.id)
        # a second live quotation on the same work order is refused
        res = self.client.post('/api/admin/quotations/', {'work_order': wo.id}, format='json')
        self.assertEqual(res.status_code, 400)

    def test_cannot_send_empty_and_sent_quote_is_locked(self):
        q = self.make_quote()
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/send/").status_code, 400)
        line = self.add_line(q['id'], kind='labor', description='فحص', unit_price=50)
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/send/").status_code, 200)
        base = f"/api/admin/quotations/{q['id']}"
        self.assertEqual(self.client.post(f'{base}/lines/', {'kind': 'labor', 'description': 'z'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(f"{base}/lines/{line['id']}/", {'unit_price': 1}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(f"{base}/lines/{line['id']}/").status_code, 400)
        self.assertEqual(self.client.patch(f'{base}/', {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(f'{base}/send/').status_code, 400)

    def test_draft_can_be_edited_and_only_admin_deletes_drafts(self):
        q = self.make_quote()
        line = self.add_line(q['id'], kind='labor', description='فحص', unit_price=50)
        res = self.client.patch(f"/api/admin/quotations/{q['id']}/lines/{line['id']}/", {'unit_price': 75}, format='json')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(Decimal(res.data['unit_price']), Decimal('75'))
        self.assertEqual(self.client.delete(f"/api/admin/quotations/{q['id']}/").status_code, 403)
        self.client.force_authenticate(self.boss)
        self.assertEqual(self.client.delete(f"/api/admin/quotations/{q['id']}/").status_code, 204)
        self.assertTrue(AuditLog.objects.filter(action='delete', object_type='quotation').exists())

    def test_sent_quote_cannot_be_deleted_even_by_admin(self):
        qid, _, _ = self.full_quote()
        self.client.force_authenticate(self.boss)
        self.assertEqual(self.client.delete(f'/api/admin/quotations/{qid}/').status_code, 400)

    def test_staff_endpoints_need_login(self):
        anon = APIClient()
        self.assertEqual(anon.get('/api/admin/quotations/').status_code, 403)
        self.assertEqual(anon.post('/api/admin/quotations/1/send/').status_code, 403)


class QuotationDecisionTests(QuoteBase):
    def test_per_line_decision_records_date_channel_and_user_and_sets_status(self):
        qid, labor, part = self.full_quote()
        res = self.decide(qid, labor, 'approved', 'phone', 'وافق على التليفون')
        self.assertEqual(res.status_code, 200, res.data)
        line = QuotationLine.objects.get(pk=labor)
        self.assertEqual(line.decision, 'approved')
        self.assertIsNotNone(line.decided_at)
        self.assertEqual((line.decided_via, line.decided_by), ('phone', 'qstaff'))
        self.assertEqual(res.data['status'], 'sent')           # one line still waiting
        self.assertEqual(res.data['pending_count'], 1)
        res = self.decide(qid, part, 'rejected', 'in_person')
        self.assertEqual(res.data['status'], 'partial')
        self.assertEqual(Decimal(res.data['approved_total']), Decimal('200'))
        log = AuditLog.objects.filter(action='quotation_decision').order_by('id').first()
        self.assertEqual(log.after['via'], 'phone')
        self.assertEqual(log.before['decision'], 'pending')

    def test_all_approved_and_all_rejected_statuses(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        self.assertEqual(self.decide(qid, part, 'approved').data['status'], 'approved')
        self.decide(qid, labor, 'rejected')
        self.assertEqual(self.decide(qid, part, 'rejected').data['status'], 'rejected')

    def test_decision_needs_a_documented_channel(self):
        qid, labor, _ = self.full_quote()
        res = self.client.post(f'/api/admin/quotations/{qid}/lines/{labor}/decision/',
                               {'decision': 'approved'}, format='json')
        self.assertEqual(res.status_code, 400)
        res = self.decide(qid, labor, 'approved', channel='link')   # staff cannot claim "link"
        self.assertEqual(res.status_code, 400)
        res = self.decide(qid, labor, 'maybe')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(QuotationLine.objects.get(pk=labor).decision, 'pending')

    def test_cannot_decide_on_a_draft(self):
        q = self.make_quote()
        line = self.add_line(q['id'], kind='labor', description='فحص', unit_price=50)
        self.assertEqual(self.decide(q['id'], line['id'], 'approved').status_code, 400)

    def test_reopening_a_decision_is_allowed_and_audited(self):
        qid, labor, _ = self.full_quote()
        self.decide(qid, labor, 'approved')
        res = self.decide(qid, labor, 'pending')
        self.assertEqual(res.status_code, 200)
        line = QuotationLine.objects.get(pk=labor)
        self.assertEqual((line.decision, line.decided_at, line.decided_via), ('pending', None, ''))
        self.assertEqual(AuditLog.objects.filter(action='quotation_decision').count(), 2)


class PublicQuotationTests(QuoteBase):
    def test_draft_is_hidden_and_sent_is_visible_without_login(self):
        q = self.make_quote()
        self.add_line(q['id'], kind='labor', description='فحص', unit_price=50)
        anon = APIClient()
        self.assertEqual(anon.get(f"/api/quotations/{q['public_token']}/").status_code, 404)
        self.client.post(f"/api/admin/quotations/{q['id']}/send/")
        res = anon.get(f"/api/quotations/{q['public_token']}/")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data['lines'][0]['description'], 'فحص')
        self.assertNotIn('public_token', res.data)
        self.assertEqual(anon.get('/api/quotations/nope/').status_code, 404)

    def test_customer_decides_each_line_from_the_link(self):
        qid, labor, part = self.full_quote()
        token = Quotation.objects.get(pk=qid).public_token
        anon = APIClient()
        res = anon.post(f'/api/quotations/{token}/decide/', {'decisions': [
            {'line': labor, 'decision': 'approved'}, {'line': part, 'decision': 'rejected'}]}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(res.data['status'], 'partial')
        line = QuotationLine.objects.get(pk=labor)
        self.assertEqual((line.decision, line.decided_via, line.decided_by), ('approved', 'link', 'العميل'))
        self.assertIsNotNone(line.decided_at)
        self.assertEqual(AuditLog.objects.filter(action='quotation_decision', after__via='link').count(), 2)

    def test_link_cannot_change_a_decided_line_or_touch_another_quotations_line(self):
        qid, labor, part = self.full_quote()
        token = Quotation.objects.get(pk=qid).public_token
        anon = APIClient()
        anon.post(f'/api/quotations/{token}/decide/', {'decisions': [{'line': labor, 'decision': 'approved'}]}, format='json')
        again = anon.post(f'/api/quotations/{token}/decide/', {'decisions': [{'line': labor, 'decision': 'rejected'}]}, format='json')
        self.assertEqual(again.status_code, 400)
        self.assertEqual(QuotationLine.objects.get(pk=labor).decision, 'approved')
        q2 = self.make_quote()
        foreign = self.add_line(q2['id'], kind='labor', description='تاني', unit_price=1)
        res = anon.post(f'/api/quotations/{token}/decide/', {'decisions': [{'line': foreign['id'], 'decision': 'approved'}]}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(QuotationLine.objects.get(pk=foreign['id']).decision, 'pending')

    def test_a_bad_item_in_the_batch_saves_nothing(self):
        qid, labor, part = self.full_quote()
        token = Quotation.objects.get(pk=qid).public_token
        res = APIClient().post(f'/api/quotations/{token}/decide/', {'decisions': [
            {'line': labor, 'decision': 'approved'}, {'line': 999999, 'decision': 'approved'}]}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(QuotationLine.objects.get(pk=labor).decision, 'pending')

    def test_old_version_link_cannot_be_decided_and_points_to_the_new_one(self):
        qid, labor, _ = self.full_quote()
        old_token = Quotation.objects.get(pk=qid).public_token
        new = self.client.post(f'/api/admin/quotations/{qid}/revise/').data
        self.client.post(f"/api/admin/quotations/{new['id']}/send/")
        anon = APIClient()
        res = anon.get(f'/api/quotations/{old_token}/')
        self.assertTrue(res.data['superseded'])
        self.assertEqual(res.data['latest_token'], new['public_token'])
        self.assertFalse(res.data['can_decide'])
        res = anon.post(f'/api/quotations/{old_token}/decide/', {'decisions': [{'line': labor, 'decision': 'approved'}]}, format='json')
        self.assertEqual(res.status_code, 400)


class QuotationReviseTests(QuoteBase):
    def test_revise_creates_a_new_version_and_supersedes_the_old_one(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        res = self.client.post(f'/api/admin/quotations/{qid}/revise/')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual((res.data['number'], res.data['version'], res.data['status']), ('QT-0001', 2, 'draft'))
        self.assertEqual(len(res.data['lines']), 2)
        self.assertTrue(all(l['decision'] == 'pending' for l in res.data['lines']))
        old = Quotation.objects.get(pk=qid)
        self.assertEqual(old.status, 'superseded')
        self.assertEqual(old.lines.get(pk=labor).decision, 'approved')   # history kept
        self.assertTrue(AuditLog.objects.filter(action='quotation_revise').exists())
        # the old one cannot be revised, edited or decided any more
        self.assertEqual(self.client.post(f'/api/admin/quotations/{qid}/revise/').status_code, 400)
        self.assertEqual(self.client.patch(f'/api/admin/quotations/{qid}/', {'notes': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.decide(qid, part, 'approved').status_code, 400)
        # list hides old versions unless asked
        self.assertEqual(len(self.client.get('/api/admin/quotations/').data), 1)
        self.assertEqual(len(self.client.get('/api/admin/quotations/?all=1').data), 2)

    def test_draft_cannot_be_revised(self):
        q = self.make_quote()
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/revise/").status_code, 400)

    def test_revision_carries_applied_lines_locked_and_keeps_work_order_links(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        self.decide(qid, part, 'rejected')
        applied = self.client.post(f'/api/admin/quotations/{qid}/apply/')
        self.assertEqual(applied.status_code, 200, applied.data)
        wo = WorkOrder.objects.get(number=applied.data['work_order_number'])
        new = self.client.post(f'/api/admin/quotations/{qid}/revise/').data
        lines = {l['description']: l for l in new['lines']}
        carried = lines['تغيير تيل']
        self.assertEqual((carried['decision'], carried['consumed']), ('approved', True))
        item = WorkOrderItem.objects.get(work_order=wo)
        self.assertEqual(item.quotation_line_id, carried['id'])      # re-pointed to the new version
        # carried line is frozen in the draft
        nurl = f"/api/admin/quotations/{new['id']}/lines/{carried['id']}/"
        self.assertEqual(self.client.patch(nurl, {'unit_price': 1}, format='json').status_code, 400)
        self.assertEqual(self.client.delete(nurl).status_code, 400)
        # the rejected part line came back as pending, editable
        self.assertEqual(lines['طقم فرامل']['decision'], 'pending')
        # work order shows the new current version
        self.assertEqual(self.client.get(f'/api/admin/work-orders/{wo.id}/').data['quotation']['label'], 'QT-0001 v2')


class QuotationApplyTests(QuoteBase):
    def test_apply_creates_work_order_items_and_parts_for_approved_lines_only(self):
        qid, labor, part = self.full_quote()
        self.assertEqual(self.client.post(f'/api/admin/quotations/{qid}/apply/').status_code, 400)  # nothing approved
        self.decide(qid, labor, 'approved')
        self.decide(qid, part, 'rejected')
        res = self.client.post(f'/api/admin/quotations/{qid}/apply/')
        self.assertEqual(res.status_code, 200, res.data)
        self.assertTrue(res.data['work_order_created'])
        wo = WorkOrder.objects.get(pk=res.data['work_order'])
        self.assertEqual((wo.customer_id, wo.vehicle_id, wo.status), (self.customer.id, self.vehicle.id, 'open'))
        self.assertEqual(wo.items.count(), 1)
        self.assertEqual(wo.items.first().total, Decimal('200'))
        self.assertEqual(wo.part_usages.count(), 0)               # rejected part not issued
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)
        self.assertTrue(AuditLog.objects.filter(action='quotation_apply').exists())
        # applying twice does not duplicate anything
        self.assertEqual(self.client.post(f'/api/admin/quotations/{qid}/apply/').status_code, 400)
        self.assertEqual(wo.items.count(), 1)

    def test_apply_issues_approved_part_at_the_quoted_price_and_updates_stock_and_audit(self):
        q = self.make_quote()
        part = self.add_line(q['id'], kind='part', part=self.part.id, quantity=2, unit_price=500)
        self.client.post(f"/api/admin/quotations/{q['id']}/send/")
        self.decide(q['id'], part['id'], 'approved')
        res = self.client.post(f"/api/admin/quotations/{q['id']}/apply/")
        self.assertEqual(res.status_code, 200, res.data)
        usage = PartUsage.objects.get()
        self.assertEqual((usage.quantity, usage.unit_price), (2, Decimal('500')))   # not the 400 list price
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 3)
        self.assertTrue(AuditLog.objects.filter(action='stock_change', object_type='part').exists())

    def test_apply_with_short_stock_rolls_everything_back(self):
        q = self.make_quote()
        labor = self.add_line(q['id'], kind='labor', description='أجرة', unit_price=100)
        part = self.add_line(q['id'], kind='part', part=self.part.id, quantity=9)
        self.client.post(f"/api/admin/quotations/{q['id']}/send/")
        self.decide(q['id'], labor['id'], 'approved')
        self.decide(q['id'], part['id'], 'approved')
        res = self.client.post(f"/api/admin/quotations/{q['id']}/apply/")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(WorkOrderItem.objects.count(), 0)
        self.assertEqual(WorkOrder.objects.count(), 0)            # the new work order is gone too
        self.assertIsNone(Quotation.objects.get(pk=q['id']).work_order_id)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)

    def test_apply_to_a_linked_work_order_and_refuses_when_it_is_closed(self):
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle)
        q = self.make_quote(work_order=wo.id)
        line = self.add_line(q['id'], kind='labor', description='أجرة', unit_price=100)
        self.client.post(f"/api/admin/quotations/{q['id']}/send/")
        self.decide(q['id'], line['id'], 'approved')
        WorkOrder.objects.filter(pk=wo.pk).update(status='done')
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/apply/").status_code, 400)
        WorkOrder.objects.filter(pk=wo.pk).update(status='in_progress')
        res = self.client.post(f"/api/admin/quotations/{q['id']}/apply/")
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.data['work_order_created'])
        self.assertEqual(wo.items.count(), 1)

    def test_draft_quote_cannot_be_applied(self):
        q = self.make_quote()
        self.add_line(q['id'], kind='labor', description='أجرة', unit_price=100)
        self.assertEqual(self.client.post(f"/api/admin/quotations/{q['id']}/apply/").status_code, 400)

    def test_deleting_an_applied_item_frees_the_line_to_be_applied_again(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        self.decide(qid, part, 'rejected')
        self.client.post(f'/api/admin/quotations/{qid}/apply/')
        item = WorkOrderItem.objects.get()
        self.assertEqual(self.client.get(f'/api/admin/quotations/{qid}/').data['unapplied_approved'], 0)
        wo_id = item.work_order_id
        self.assertEqual(self.client.delete(f'/api/admin/work-orders/{wo_id}/items/{item.id}/').status_code, 204)
        self.assertEqual(self.client.get(f'/api/admin/quotations/{qid}/').data['unapplied_approved'], 1)


class NoExtraWorkTests(QuoteBase):
    def test_work_order_with_a_quotation_refuses_unapproved_items_and_parts(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle)
        Quotation.objects.filter(pk=qid).update(work_order=wo)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/items/',
                               {'work_order': wo.id, 'description': 'شغل زيادة', 'quantity': 1, 'unit_price': 50}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertIn('مقايسة', res.data['detail'])
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/parts/',
                               {'work_order': wo.id, 'part': self.part.id, 'quantity': 1}, format='json')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(wo.items.count() + wo.part_usages.count(), 0)
        self.part.refresh_from_db()
        self.assertEqual(self.part.stock_qty, 5)

    def test_extra_work_goes_through_a_new_version_with_documented_approval(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        self.decide(qid, part, 'rejected')
        self.client.post(f'/api/admin/quotations/{qid}/apply/')
        wo_id = Quotation.objects.get(pk=qid).work_order_id
        new = self.client.post(f'/api/admin/quotations/{qid}/revise/').data
        extra = self.add_line(new['id'], kind='labor', description='شغل زيادة', quantity=1, unit_price=300)
        self.client.post(f"/api/admin/quotations/{new['id']}/send/")
        # not applied until approved
        self.assertEqual(self.client.post(f"/api/admin/quotations/{new['id']}/apply/").status_code, 400)
        self.decide(new['id'], extra['id'], 'approved', 'whatsapp', 'وافق برسالة واتساب')
        res = self.client.post(f"/api/admin/quotations/{new['id']}/apply/")
        self.assertEqual(res.status_code, 200, res.data)
        self.assertEqual(WorkOrderItem.objects.filter(work_order_id=wo_id).count(), 2)
        added = WorkOrderItem.objects.get(description='شغل زيادة')
        self.assertEqual(added.quotation_line.decided_via, 'whatsapp')

    def test_work_orders_without_a_quotation_work_as_before(self):
        wo = WorkOrder.objects.create(customer=self.customer)
        res = self.client.post(f'/api/admin/work-orders/{wo.id}/items/',
                               {'work_order': wo.id, 'description': 'أجرة', 'quantity': 1, 'unit_price': 50}, format='json')
        self.assertEqual(res.status_code, 201)
        # a superseded-only history does not block either (cannot happen without a live one, but the rule is "live")
        self.assertEqual(self.client.post(f'/api/admin/work-orders/{wo.id}/parts/',
                         {'work_order': wo.id, 'part': self.part.id, 'quantity': 1}, format='json').status_code, 201)


class QuotationInvoiceLinkTests(QuoteBase):
    def test_invoice_from_the_work_order_links_the_quotation_and_bills_only_approved_work(self):
        qid, labor, part = self.full_quote()
        self.decide(qid, labor, 'approved')
        self.decide(qid, part, 'rejected')
        wo_id = self.client.post(f'/api/admin/quotations/{qid}/apply/').data['work_order']
        res = self.client.post(f'/api/admin/work-orders/{wo_id}/invoice/')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(res.data['quotation_label'], 'QT-0001 v1')
        self.assertEqual([l['description'] for l in res.data['lines']], ['تغيير تيل'])
        self.assertEqual(Decimal(res.data['total']), Decimal('200'))
        quote = self.client.get(f'/api/admin/quotations/{qid}/').data
        self.assertEqual(quote['invoices'][0]['number'], res.data['number'])
        self.assertEqual(self.client.get(f'/api/admin/work-orders/{wo_id}/').data['quotation']['label'], 'QT-0001 v1')

    def test_invoice_quotation_link_cannot_be_written_through_the_api(self):
        qid, labor, _ = self.full_quote()
        inv = Invoice.objects.create(customer=self.customer)
        self.client.patch(f'/api/admin/invoices/{inv.id}/', {'quotation': qid}, format='json')
        inv.refresh_from_db()
        self.assertIsNone(inv.quotation_id)

    def test_customer_with_a_quotation_cannot_be_deleted(self):
        self.make_quote()
        self.client.force_authenticate(self.boss)
        res = self.client.delete(f'/api/admin/customers/{self.customer.id}/')
        self.assertEqual(res.status_code, 400)
        self.assertTrue(Customer.objects.filter(pk=self.customer.id).exists())

