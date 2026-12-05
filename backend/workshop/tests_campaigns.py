from django.contrib.auth import get_user_model
from rest_framework.test import APIClient, APITestCase

from audit.models import AuditLog
from workshop.addons import ADDONS, catalog, flags
from workshop.models import WorkshopSettings

U = get_user_model()


class Base(APITestCase):
    def setUp(self):
        self.boss = U.objects.create_user('cboss', password='x', is_staff=True, is_superuser=True)
        self.staff = U.objects.create_user('cstaff', password='x', is_staff=True)
        self.client.force_authenticate(self.boss)


class CampaignsAddonTests(Base):
    def test_campaigns_is_one_more_addon_and_starts_off(self):
        self.assertIn('campaigns', ADDONS)
        item = next(f for f in catalog() if f['key'] == 'campaigns')
        self.assertFalse(item['on'])
        self.assertFalse(flags()['campaigns'])
        for field in ('ar', 'en', 'ar_desc', 'en_desc'):
            self.assertTrue(item[field].strip(), field)
        self.assertEqual(item['gate'], 'all')

    def test_every_addon_has_a_bilingual_name_and_description(self):
        for f in catalog():
            for field in ('ar', 'en', 'ar_desc', 'en_desc'):
                self.assertTrue(f[field].strip(), (f['key'], field))
            self.assertIn(f['gate'], ('all', 'write'))

    def test_settings_endpoint_lists_campaigns_with_its_description(self):
        res = self.client.get('/api/admin/addons/')
        self.assertEqual(res.status_code, 200)
        item = next(f for f in res.data['catalog'] if f['key'] == 'campaigns')
        self.assertFalse(item['on'])
        self.assertIn('حملة', item['ar_desc'])
        self.assertIn('campaign', item['en_desc'])


class CampaignsApiGateTests(Base):
    def test_api_refuses_while_off_with_a_clear_feature_off_response(self):
        res = self.client.get('/api/admin/campaigns/')
        self.assertEqual(res.status_code, 403)
        body = res.json()
        self.assertEqual(body['code'], 'feature_off')
        self.assertEqual(body['addon'], 'campaigns')
        self.assertIn('مقفولة', body['detail'])
        self.assertNotIn('rows', body)  # مش قايمة فاضية شكلها بيانات مكسورة

    def test_api_answers_in_english_when_the_ui_is_english(self):
        res = self.client.get('/api/admin/campaigns/', HTTP_ACCEPT_LANGUAGE='en')
        self.assertEqual(res.status_code, 403)
        self.assertIn('is off', res.json()['detail'])

    def test_api_serves_data_after_the_switch_is_on(self):
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json')
        self.assertEqual(self.client.get('/api/admin/campaigns/').status_code, 200)

    def test_switch_off_closes_the_api_again(self):
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json')
        self.assertEqual(self.client.get('/api/admin/campaigns/').status_code, 200)
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': False}}, format='json')
        self.assertEqual(self.client.get('/api/admin/campaigns/').status_code, 403)


class PersistenceTests(Base):
    def test_switch_is_saved_on_the_server_for_every_admin(self):
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json')
        self.assertTrue(WorkshopSettings.get_solo().addon_campaigns)
        other = U.objects.create_user('cother', password='x', is_staff=True, is_superuser=True)
        second = APIClient()
        second.force_authenticate(other)
        self.assertTrue(second.get('/api/admin/addons/').data['addons']['campaigns'])
        self.assertEqual(second.get('/api/admin/campaigns/').status_code, 200)

    def test_switch_is_audited_like_every_other_addon(self):
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json')
        log = AuditLog.objects.filter(action='addon_toggle').order_by('-id').first()
        self.assertEqual(log.after, {'campaigns': True})
        self.assertEqual(log.before, {'campaigns': False})
        self.assertEqual(log.object_label, 'الحملات')

    def test_staff_cannot_switch_campaigns(self):
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json').status_code, 403)
        self.assertFalse(flags()['campaigns'])

    def test_one_switch_does_not_open_another(self):
        self.client.patch('/api/admin/addons/', {'addons': {'campaigns': True}}, format='json')
        self.assertEqual(self.client.post('/api/admin/quotations/', {}, format='json').status_code, 403)
        self.assertEqual(self.client.get('/api/admin/warranties/').status_code, 200)
        self.client.patch('/api/admin/addons/', {'addons': {'quotations': True}}, format='json')
        self.assertEqual(self.client.get('/api/admin/campaigns/').status_code, 200)

    def test_core_endpoints_are_never_gated(self):
        for url in ('/api/admin/work-orders/', '/api/admin/bookings/', '/api/admin/customers/', '/api/admin/parts/'):
            self.assertEqual(self.client.get(url).status_code, 200, url)
