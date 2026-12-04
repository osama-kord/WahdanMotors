from unittest import mock

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from audit.models import AuditLog
from customers.models import Customer
from services import storage
from workshop.inspections import seed_defaults
from workshop.models import (Inspection, InspectionItem, InspectionPhoto, InspectionTemplate,
                             Vehicle, WorkOrder)

U = get_user_model()
FAKE = {'public_id': 'wahdan-motors/inspections/x1', 'url': 'https://img.test/x1.jpg',
        'thumb_url': 'https://img.test/x1t.jpg', 'width': 100, 'height': 80}


class Base(APITestCase):
    def setUp(self):
        from workshop.addons import set_all
        set_all(True)
        self.staff = U.objects.create_user('istaff', password='x', is_staff=True)
        self.boss = U.objects.create_user('iboss', password='x', is_staff=True, is_superuser=True)
        self.client.force_authenticate(self.staff)
        self.customer = Customer.objects.create(name='عميل الفحص', phone='+201012345633')
        self.other = Customer.objects.create(name='عميل تاني', phone='+201012345644')
        self.vehicle = Vehicle.objects.create(customer=self.customer, make='كيا', model='سيراتو',
                                              vehicle_type='passenger', mileage=50000)
        seed_defaults()

    def start(self, **extra):
        res = self.client.post('/api/admin/inspections/', {'vehicle': self.vehicle.id, **extra}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        return res.data

    def item(self, ins, name_part=None):
        items = ins['items']
        return items[0] if not name_part else next(i for i in items if name_part in i['name'])

    def check_all_ok(self, ins):
        for it in ins['items']:
            r = self.client.patch(f"/api/admin/inspections/{ins['id']}/items/{it['id']}/",
                                  {'condition': 'ok'}, format='json')
            self.assertEqual(r.status_code, 200, r.data)


class TemplateTests(Base):
    def test_seed_is_idempotent_and_covers_all_systems_per_type(self):
        self.assertEqual(seed_defaults(), 0)
        tpl = InspectionTemplate.objects.get(vehicle_type='passenger')
        systems = set(tpl.items.values_list('system', flat=True))
        for s in ('engine', 'gearbox', 'suspension', 'brakes', 'electrical', 'ac', 'tyres'):
            self.assertIn(s, systems)
        self.assertEqual(InspectionTemplate.objects.count(), 5)
        moto = InspectionTemplate.objects.get(vehicle_type='motorcycle')
        self.assertNotIn('ac', set(moto.items.values_list('system', flat=True)))

    def test_only_admin_edits_templates_staff_can_read(self):
        self.assertEqual(self.client.get('/api/admin/inspection-templates/').status_code, 200)
        r = self.client.post('/api/admin/inspection-templates/', {'name': 'x'}, format='json')
        self.assertEqual(r.status_code, 403)
        self.assertEqual(self.client.post('/api/admin/inspection-templates/seed-defaults/').status_code, 403)
        self.client.force_authenticate(self.boss)
        r = self.client.post('/api/admin/inspection-templates/', {'name': 'قائمة خاصة', 'vehicle_type': 'suv'},
                             format='json')
        self.assertEqual(r.status_code, 201)
        r2 = self.client.post(f"/api/admin/inspection-templates/{r.data['id']}/items/",
                              {'system': 'engine', 'name': 'بند جديد'}, format='json')
        self.assertEqual(r2.status_code, 201)
        r3 = self.client.patch(f"/api/admin/inspection-templates/{r.data['id']}/items/{r2.data['id']}/",
                               {'is_active': False}, format='json')
        self.assertFalse(r3.data['is_active'])

    def test_anonymous_cannot_read_templates(self):
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get('/api/admin/inspection-templates/').status_code, 403)


class InspectionFlowTests(Base):
    def test_start_copies_template_for_vehicle_type_and_prefills_mileage(self):
        ins = self.start()
        self.assertTrue(ins['number'].startswith('INS-'))
        self.assertEqual(ins['customer'], self.customer.id)
        self.assertEqual(ins['mileage'], 50000)
        self.assertEqual(ins['template_name'], 'فحص شامل - ملاكي')
        self.assertGreater(len(ins['items']), 20)
        self.assertTrue(all(i['condition'] == 'unchecked' for i in ins['items']))
        self.assertTrue(AuditLog.objects.filter(action='inspection_create').exists())

    def test_vehicle_without_type_falls_back_to_passenger_checklist(self):
        v = Vehicle.objects.create(customer=self.customer, make='x', model='y')
        r = self.client.post('/api/admin/inspections/', {'vehicle': v.id}, format='json')
        self.assertEqual(r.data['template_name'], 'فحص شامل - ملاكي')
        self.assertGreater(len(r.data['items']), 20)

    def test_inactive_template_items_are_not_copied_and_template_edit_does_not_change_old_inspections(self):
        tpl = InspectionTemplate.objects.get(vehicle_type='passenger')
        first = tpl.items.first()
        first.is_active = False
        first.save()
        ins = self.start()
        self.assertNotIn(first.name, [i['name'] for i in ins['items'] if i['system'] == first.system and i['position'] == first.position])
        count = len(ins['items'])
        tpl.items.create(system='engine', name='بند بعد الفحص', position=99)
        self.assertEqual(Inspection.objects.get(pk=ins['id']).items.count(), count)

    def test_intake_without_template_has_no_items_and_stores_condition_fields(self):
        ins = self.start(stage='intake', fuel_level='half', warning_lights='لمبة الزيت',
                         exterior_notes='خدش في الباب اليمين', belongings='شاحن موبايل', mileage=51000)
        self.assertEqual(ins['items'], [])
        self.assertEqual(ins['fuel_level'], 'half')
        self.assertEqual(ins['exterior_notes'], 'خدش في الباب اليمين')
        self.assertEqual(ins['mileage'], 51000)

    def test_work_order_must_match_vehicle_and_customer(self):
        wo = WorkOrder.objects.create(customer=self.other)
        r = self.client.post('/api/admin/inspections/', {'vehicle': self.vehicle.id, 'work_order': wo.id},
                             format='json')
        self.assertEqual(r.status_code, 400)
        wo2 = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle, mileage_in=52000)
        ins = self.start(work_order=wo2.id)
        self.assertEqual(ins['mileage'], 52000)
        self.assertEqual(ins['work_order_number'], wo2.number)
        detail = self.client.get(f'/api/admin/work-orders/{wo2.id}/').data
        self.assertEqual(detail['inspections'][0]['number'], ins['number'])

    def test_fault_needs_severity_and_ok_clears_it(self):
        ins = self.start()
        url = f"/api/admin/inspections/{ins['id']}/items/{ins['items'][0]['id']}/"
        self.assertEqual(self.client.patch(url, {'condition': 'repair'}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'condition': 'bogus'}, format='json').status_code, 400)
        r = self.client.patch(url, {'condition': 'repair', 'severity': 'high', 'notes': 'تسريب'}, format='json')
        self.assertEqual((r.data['condition'], r.data['severity'], r.data['notes']), ('repair', 'high', 'تسريب'))
        r = self.client.patch(url, {'condition': 'ok'}, format='json')
        self.assertEqual(r.data['severity'], '')

    def test_ad_hoc_item_and_delete(self):
        ins = self.start()
        r = self.client.post(f"/api/admin/inspections/{ins['id']}/items/",
                             {'system': 'body', 'name': 'الزجاج الأمامي'}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertEqual(self.client.post(f"/api/admin/inspections/{ins['id']}/items/",
                                          {'system': 'zzz', 'name': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.client.post(f"/api/admin/inspections/{ins['id']}/items/",
                                          {'system': 'body', 'name': ' '}, format='json').status_code, 400)
        d = self.client.delete(f"/api/admin/inspections/{ins['id']}/items/{r.data['id']}/")
        self.assertEqual(d.status_code, 204)

    def test_complete_requires_all_items_checked_then_locks(self):
        ins = self.start()
        r = self.client.post(f"/api/admin/inspections/{ins['id']}/complete/")
        self.assertEqual(r.status_code, 400)
        self.check_all_ok(ins)
        r = self.client.post(f"/api/admin/inspections/{ins['id']}/complete/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['status'], 'completed')
        self.assertTrue(AuditLog.objects.filter(action='inspection_complete').exists())
        url = f"/api/admin/inspections/{ins['id']}/items/{ins['items'][0]['id']}/"
        self.assertEqual(self.client.patch(url, {'condition': 'repair', 'severity': 'low'},
                                           format='json').status_code, 400)
        self.assertEqual(self.client.patch(f"/api/admin/inspections/{ins['id']}/", {'summary': 'x'},
                                           format='json').status_code, 400)
        self.assertEqual(self.client.post(f"/api/admin/inspections/{ins['id']}/items/",
                                          {'name': 'x'}, format='json').status_code, 400)

    def test_reopen_is_admin_only_audited_and_closes_the_shared_link(self):
        ins = self.start(stage='intake')
        iid = ins['id']
        self.client.post(f'/api/admin/inspections/{iid}/complete/')
        self.client.post(f'/api/admin/inspections/{iid}/share/')
        token = ins['public_token']
        self.assertEqual(self.client.get(f'/api/inspections/{token}/').status_code, 200)
        self.assertEqual(self.client.post(f'/api/admin/inspections/{iid}/reopen/').status_code, 403)
        self.client.force_authenticate(self.boss)
        r = self.client.post(f'/api/admin/inspections/{iid}/reopen/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['status'], 'draft')
        self.assertIsNone(r.data['shared_at'])
        self.assertTrue(AuditLog.objects.filter(action='inspection_reopen').exists())
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f'/api/inspections/{token}/').status_code, 404)

    def test_delete_only_admin_only_draft_not_shared(self):
        ins = self.start(stage='intake')
        iid = ins['id']
        self.assertEqual(self.client.delete(f'/api/admin/inspections/{iid}/').status_code, 403)
        self.client.force_authenticate(self.boss)
        self.client.post(f'/api/admin/inspections/{iid}/complete/')
        self.assertEqual(self.client.delete(f'/api/admin/inspections/{iid}/').status_code, 400)
        self.client.post(f'/api/admin/inspections/{iid}/reopen/')
        self.assertEqual(self.client.delete(f'/api/admin/inspections/{iid}/').status_code, 204)
        self.assertTrue(AuditLog.objects.filter(action='delete', object_type='inspection').exists())

    def test_cannot_move_inspection_to_another_vehicle(self):
        ins = self.start()
        v2 = Vehicle.objects.create(customer=self.customer, make='x', model='y')
        r = self.client.patch(f"/api/admin/inspections/{ins['id']}/", {'vehicle': v2.id}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_list_filters(self):
        a = self.start()
        self.start(stage='intake')
        r = self.client.get('/api/admin/inspections/?stage=intake')
        self.assertEqual(len(r.data), 1)
        self.assertNotIn('items', r.data[0])
        self.assertEqual(len(self.client.get(f'/api/admin/inspections/?vehicle={self.vehicle.id}').data), 2)
        self.assertEqual(len(self.client.get(f"/api/admin/inspections/?search={a['number']}").data), 1)


class PhotoTests(Base):
    def upload(self, ins, item=None, **extra):
        data = {'image': SimpleUploadedFile('a.jpg', b'\xff\xd8x', content_type='image/jpeg'), **extra}
        if item:
            data['item'] = item
        return self.client.post(f"/api/admin/inspections/{ins['id']}/photos/", data, format='multipart')

    @mock.patch.object(storage, 'upload_image', return_value=FAKE)
    def test_photo_on_item_and_general_photo(self, up):
        ins = self.start()
        r = self.upload(ins, ins['items'][0]['id'], caption='تسريب')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['caption'], 'تسريب')
        self.assertEqual(self.upload(ins).status_code, 201)
        full = self.client.get(f"/api/admin/inspections/{ins['id']}/").data
        self.assertEqual(len(full['items'][0]['photos']), 1)
        self.assertEqual(len(full['photos']), 1)
        self.assertEqual(AuditLog.objects.filter(action='inspection_photo').count(), 2)
        self.assertEqual(up.call_args.kwargs.get('folder'), 'wahdan-motors/inspections')

    @mock.patch.object(storage, 'delete_image')
    @mock.patch.object(storage, 'upload_image', return_value=FAKE)
    def test_delete_photo_removes_from_storage_and_is_audited(self, up, dele):
        ins = self.start()
        pid = self.upload(ins).data['id']
        r = self.client.delete(f"/api/admin/inspections/{ins['id']}/photos/{pid}/")
        self.assertEqual(r.status_code, 204)
        dele.assert_called_once_with(FAKE['public_id'])
        self.assertEqual(InspectionPhoto.objects.count(), 0)
        self.assertEqual(AuditLog.objects.filter(action='inspection_photo').count(), 2)

    def test_upload_without_storage_gives_arabic_message(self):
        ins = self.start()
        with self.settings(GALLERY_STORAGE=''):
            r = self.upload(ins)
        self.assertEqual(r.status_code, 400)
        self.assertIn('رفع الصور', r.data['detail'])

    def test_no_file_and_foreign_item_rejected(self):
        ins = self.start()
        other = self.start()
        self.assertEqual(self.client.post(f"/api/admin/inspections/{ins['id']}/photos/", {}, format='multipart').status_code, 400)
        with mock.patch.object(storage, 'upload_image', return_value=FAKE):
            r = self.upload(ins, other['items'][0]['id'])
        self.assertEqual(r.status_code, 404)

    @mock.patch.object(storage, 'upload_image', return_value=FAKE)
    def test_photo_locked_after_complete(self, up):
        ins = self.start(stage='intake')
        self.client.post(f"/api/admin/inspections/{ins['id']}/complete/")
        self.assertEqual(self.upload(ins).status_code, 400)

    @mock.patch.object(storage, 'upload_image', return_value=FAKE)
    def test_photo_limit(self, up):
        ins = self.start(stage='intake')
        for _ in range(30):
            self.assertEqual(self.upload(ins).status_code, 201)
        self.assertEqual(self.upload(ins).status_code, 400)

    def test_upload_requires_staff(self):
        ins = self.start(stage='intake')
        self.client.force_authenticate(None)
        self.assertIn(self.upload(ins).status_code, (401, 403))


class ReportTests(Base):
    def make_shared(self):
        ins = self.start()
        iid = ins['id']
        it = self.item(ins, 'زيت المحرك')
        self.client.patch(f"/api/admin/inspections/{iid}/items/{it['id']}/",
                          {'condition': 'repair', 'severity': 'critical', 'notes': 'تسريب شديد'}, format='json')
        self.client.patch(f'/api/admin/inspections/{iid}/', {'summary': 'محتاجة إصلاح الزيت', 'inspector': 'م. كريم'}, format='json')
        with mock.patch.object(storage, 'upload_image', return_value=FAKE):
            self.client.post(f'/api/admin/inspections/{iid}/photos/',
                             {'image': SimpleUploadedFile('a.jpg', b'x', content_type='image/jpeg'), 'item': it['id']},
                             format='multipart')
        for other in self.client.get(f'/api/admin/inspections/{iid}/').data['items']:
            if other['condition'] == 'unchecked':
                self.client.patch(f"/api/admin/inspections/{iid}/items/{other['id']}/", {'condition': 'ok'}, format='json')
        self.client.post(f'/api/admin/inspections/{iid}/complete/')
        return iid, ins['public_token']

    def test_report_hidden_until_completed_and_shared(self):
        ins = self.start(stage='intake')
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f"/api/inspections/{ins['public_token']}/").status_code, 404)
        self.client.force_authenticate(self.staff)
        self.client.post(f"/api/admin/inspections/{ins['id']}/complete/")
        self.client.force_authenticate(None)
        self.assertEqual(self.client.get(f"/api/inspections/{ins['public_token']}/").status_code, 404)

    def test_share_requires_completed(self):
        ins = self.start(stage='intake')
        self.assertEqual(self.client.post(f"/api/admin/inspections/{ins['id']}/share/").status_code, 400)

    def test_public_report_content_and_no_internal_fields(self):
        iid, token = self.make_shared()
        self.assertEqual(self.client.post(f'/api/admin/inspections/{iid}/share/').status_code, 200)
        self.client.force_authenticate(None)
        r = self.client.get(f'/api/inspections/{token}/')
        self.assertEqual(r.status_code, 200)
        d = r.data
        self.assertEqual(d['counts']['repair'], 1)
        self.assertEqual(d['summary'], 'محتاجة إصلاح الزيت')
        engine = next(g for g in d['groups'] if g['system'] == 'engine')
        oil = next(i for i in engine['items'] if 'زيت المحرك' in i['name'])
        self.assertEqual((oil['condition'], oil['severity'], oil['notes']), ('repair', 'critical', 'تسريب شديد'))
        self.assertEqual(oil['photos'][0]['url'], FAKE['url'])
        for forbidden in ('public_token', 'created_by', 'customer', 'id'):
            self.assertNotIn(forbidden, d)
        self.assertNotIn('phone', str(d))
        self.assertEqual(self.client.get('/api/inspections/nope/').status_code, 404)

    def test_share_is_audited_each_time_but_shared_at_set_once(self):
        iid, _ = self.make_shared()
        a = self.client.post(f'/api/admin/inspections/{iid}/share/').data['shared_at']
        b = self.client.post(f'/api/admin/inspections/{iid}/share/').data['shared_at']
        self.assertEqual(a, b)
        self.assertEqual(AuditLog.objects.filter(action='inspection_share').count(), 2)

    def test_intake_and_handover_documents_for_same_work_order(self):
        wo = WorkOrder.objects.create(customer=self.customer, vehicle=self.vehicle)
        a = self.start(stage='intake', work_order=wo.id, exterior_notes='خدش')
        b = self.start(stage='handover', work_order=wo.id, exterior_notes='نضيف', no_template=True)
        stages = [i['stage'] for i in self.client.get(f'/api/admin/work-orders/{wo.id}/').data['inspections']]
        self.assertEqual(sorted(stages), ['handover', 'intake'])
        self.assertEqual(b['items'], [])
        self.assertEqual(a['exterior_notes'], 'خدش')

    def test_vehicle_type_is_saved_and_deleting_vehicle_with_inspection_is_protected(self):
        r = self.client.patch(f'/api/admin/vehicles/{self.vehicle.id}/', {'vehicle_type': 'suv'}, format='json')
        self.assertEqual(r.status_code, 200, getattr(r, 'data', None))
        self.assertEqual(r.data['vehicle_type'], 'suv')
        self.start()
        r = self.client.delete(f'/api/admin/vehicles/{self.vehicle.id}/')
        self.assertIn(r.status_code, (400, 403, 409))
        self.assertTrue(Vehicle.objects.filter(pk=self.vehicle.pk).exists())
