from datetime import date, timedelta

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from locations.models import Location
from sitecontent.models import SiteContent
from workshop.availability import check_slot, slots_for
from workshop.models import WorkshopSettings


def next_weekday(weekday):
    d = date.today() + timedelta(days=1)
    while d.weekday() != weekday:
        d += timedelta(days=1)
    return d


def rows(**over):
    base = {d: {'day': d, 'closed': False, 'open': '09:00', 'close': '18:00'} for d in range(7)}
    for d, patch in over.items():
        base[int(d.lstrip('d'))].update(patch)
    return [base[d] for d in range(7)]


class PerDayHoursTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_superuser('boss', password='x')
        self.settings = WorkshopSettings.get_solo()
        self.settings.hours = rows(d4={'closed': True}, d5={'open': '10:00', 'close': '14:00'})
        self.settings.save()

    def test_legacy_columns_are_derived_from_hours(self):
        s = WorkshopSettings.objects.get(pk=1)
        self.assertEqual(s.working_days, '0,1,2,3,5,6')
        self.assertEqual((str(s.open_time)[:5], str(s.close_time)[:5]), ('09:00', '18:00'))

    def test_empty_hours_fall_back_to_legacy_columns(self):
        WorkshopSettings.objects.filter(pk=1).update(hours=[], working_days='0,1', open_time='08:00', close_time='12:00')
        s = WorkshopSettings.objects.get(pk=1)
        self.assertEqual(s.day_list, ['0', '1'])
        self.assertEqual(s.get_hours()[0]['open'], '08:00')

    def test_closed_day_has_no_slots_and_is_refused(self):
        friday = next_weekday(4)
        self.assertEqual(slots_for(friday), [])
        ok, reason = check_slot(friday, __import__('datetime').time(10, 0))
        self.assertFalse(ok)
        self.assertIn('مغلقة', reason)
        res = self.client.get('/api/availability/', {'date': friday.isoformat()})
        self.assertFalse(res.data['is_working_day'])

    def test_per_day_times_drive_slots(self):
        saturday = next_weekday(5)
        slots = slots_for(saturday)
        self.assertEqual(slots[0]['time'], '10:00')
        self.assertEqual(slots[-1]['time'], '13:00')
        monday = next_weekday(0)
        self.assertEqual(slots_for(monday)[0]['time'], '09:00')
        ok, _ = check_slot(saturday, __import__('datetime').time(15, 0))
        self.assertFalse(ok)

    def test_public_site_info_reads_the_same_store(self):
        info = self.client.get('/api/site-info/').data
        self.assertEqual(info['opening_hours'], self.settings.get_hours())
        self.assertTrue(info['opening_hours'][4]['closed'])
        self.assertEqual(info['hours']['working_days'], [0, 1, 2, 3, 5, 6])

    def test_toggling_a_day_closed_closes_booking_and_public_text_together(self):
        self.client.force_authenticate(self.admin)
        new = rows(d4={'closed': True}, d5={'open': '10:00', 'close': '14:00'}, d2={'closed': True})
        res = self.client.patch('/api/admin/workshop/settings/', {'hours': new}, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        wednesday = next_weekday(2)
        self.assertEqual(slots_for(wednesday), [])
        info = self.client.get('/api/site-info/').data
        self.assertTrue(info['opening_hours'][2]['closed'])

    def test_settings_api_validation(self):
        self.client.force_authenticate(self.admin)
        url = '/api/admin/workshop/settings/'
        self.assertEqual(self.client.patch(url, {'hours': rows()[:3]}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'hours': rows(d0={'open': '18:00', 'close': '09:00'})}, format='json').status_code, 400)
        self.assertEqual(self.client.patch(url, {'hours': rows(d0={'open': '9am'})}, format='json').status_code, 400)
        all_closed = [{'day': d, 'closed': True, 'open': '', 'close': ''} for d in range(7)]
        self.assertEqual(self.client.patch(url, {'hours': all_closed}, format='json').status_code, 400)
        short = rows(d0={'open': '09:00', 'close': '09:30'})
        self.assertEqual(self.client.patch(url, {'hours': short, 'slot_minutes': 60}, format='json').status_code, 400)
        self.assertEqual(self.client.get(url).data['hours'][4]['closed'], True)

    def test_phone_and_whatsapp_live_on_the_location(self):
        Location.objects.create(name_ar='الورشة', address_ar='عنوان', phone='+201012345678',
                                whatsapp='+201112345678')
        info = self.client.get('/api/site-info/').data
        self.assertEqual(info['phone'], '+201012345678')
        self.assertEqual(info['whatsapp'], '+201112345678')
        Location.objects.update(whatsapp='')
        self.assertEqual(self.client.get('/api/site-info/').data['whatsapp'], '+201012345678')
        self.client.force_authenticate(self.admin)
        loc = Location.objects.first()
        bad = self.client.patch(f'/api/admin/locations/{loc.id}/', {'whatsapp': '123'}, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertNotIn('phone', self.client.get('/api/admin/site-content/').data)
