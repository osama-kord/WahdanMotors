from django.contrib.auth import get_user_model
from django.test import TestCase

from audit.models import AuditLog

U = get_user_model()


class AccountScreenTests(TestCase):
    """شاشة حسابي في اللوحة: تغيير اسم المستخدم وكلمة المرور بتاعة المستخدم نفسه بس."""

    def setUp(self):
        self.boss = U.objects.create_user('wahdan', password='Old-Pass-2026', is_staff=True, is_superuser=True)
        self.staff = U.objects.create_user('tech', password='Tech-Pass-2026', is_staff=True)
        self.other = U.objects.create_user('someone-else', password='Other-Pass-2026', is_staff=True)
        self.client.force_login(self.boss)

    def post(self, **payload):
        return self.client.post('/api/auth/account/', payload, content_type='application/json')

    def test_anonymous_cannot_read_or_change(self):
        self.client.logout()
        self.assertEqual(self.client.get('/api/auth/account/').status_code, 401)
        self.assertEqual(self.post(current_password='x', username='new-name').status_code, 401)

    def test_non_staff_cannot_use_it(self):
        outsider = U.objects.create_user('outsider', password='Outsider-2026')
        self.client.force_login(outsider)
        self.assertEqual(self.client.get('/api/auth/account/').status_code, 401)
        self.assertEqual(self.post(current_password='Outsider-2026', username='new-name').status_code, 401)

    def test_get_returns_the_logged_in_account(self):
        res = self.client.get('/api/auth/account/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()['username'], 'wahdan')
        self.assertEqual(res.json()['role'], 'admin')
        self.assertEqual(res.json()['password_min_length'], 8)

    def test_current_password_is_required(self):
        res = self.post(username='newname')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['current_password'][0]['code'], 'current_password_required')
        self.boss.refresh_from_db()
        self.assertEqual(self.boss.username, 'wahdan')

    def test_wrong_current_password_changes_nothing(self):
        res = self.post(current_password='not-my-password', username='newname', password='Brand-New-2026')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['current_password'][0]['code'], 'wrong_current_password')
        self.boss.refresh_from_db()
        self.assertEqual(self.boss.username, 'wahdan')
        self.assertTrue(self.boss.check_password('Old-Pass-2026'))
        self.assertEqual(AuditLog.objects.filter(action='account_update').count(), 0)

    def test_weak_password_is_refused_by_django_validators_in_english(self):
        res = self.post(current_password='Old-Pass-2026', password='12345678', lang='en')
        self.assertEqual(res.status_code, 400)
        codes = [e['code'] for e in res.json()['errors']['password']]
        self.assertIn('password_entirely_numeric', codes)
        self.assertIn('password_too_common', codes)
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.check_password('Old-Pass-2026'))

    def test_short_password_code_comes_back_in_arabic_request(self):
        res = self.post(current_password='Old-Pass-2026', password='Ab1', lang='ar')
        self.assertEqual(res.status_code, 400)
        codes = [e['code'] for e in res.json()['errors']['password']]
        self.assertIn('password_too_short', codes)

    def test_password_similar_to_the_username_is_refused(self):
        res = self.post(current_password='Old-Pass-2026', password='wahdan1234')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password_too_similar', [e['code'] for e in res.json()['errors']['password']])

    def test_confirmation_must_match(self):
        res = self.post(current_password='Old-Pass-2026', password='Brand-New-2026', confirm_password='Brand-New-2027')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password_mismatch', [e['code'] for e in res.json()['errors']['password']])

    def test_new_password_must_differ_from_the_current_one(self):
        res = self.post(current_password='Old-Pass-2026', password='Old-Pass-2026')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password_unchanged', [e['code'] for e in res.json()['errors']['password']])

    def test_username_already_taken_is_refused_case_insensitively(self):
        res = self.post(current_password='Old-Pass-2026', username='Someone-Else')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['username'][0]['code'], 'username_taken')
        self.other.refresh_from_db()
        self.assertEqual(self.other.username, 'someone-else')

    def test_username_with_forbidden_characters_is_refused(self):
        res = self.post(current_password='Old-Pass-2026', username='bad name!')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['username'][0]['code'], 'username_invalid')

    def test_empty_username_is_refused(self):
        res = self.post(current_password='Old-Pass-2026', username='   ')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['username'][0]['code'], 'username_required')

    def test_nothing_to_change_is_reported(self):
        res = self.post(current_password='Old-Pass-2026', username='wahdan')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['detail'][0]['code'], 'nothing_to_change')

    def test_username_change_works_and_the_new_username_can_sign_in(self):
        res = self.post(current_password='Old-Pass-2026', username='wahdan-admin')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['username'], 'wahdan-admin')
        self.assertEqual(res.json()['changed'], ['username'])
        self.boss.refresh_from_db()
        self.assertEqual(self.boss.username, 'wahdan-admin')
        self.assertFalse(self.client.login(username='wahdan', password='Old-Pass-2026'))
        self.assertTrue(self.client.login(username='wahdan-admin', password='Old-Pass-2026'))

    def test_password_change_works_the_new_password_signs_in_and_the_session_survives(self):
        res = self.post(current_password='Old-Pass-2026', password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['changed'], ['password'])
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.check_password('Brand-New-2026'))
        self.assertFalse(self.client.login(username='wahdan', password='Old-Pass-2026'))
        # الجلسة الحالية لازم تفضل شغالة بعد التغيير
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 200)
        self.assertTrue(self.client.login(username='wahdan', password='Brand-New-2026'))

    def test_both_change_together(self):
        res = self.post(current_password='Old-Pass-2026', username='wahdan-admin',
                        password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.json()['changed'], ['username', 'password'])
        self.assertTrue(self.client.login(username='wahdan-admin', password='Brand-New-2026'))

    def test_it_only_ever_edits_the_logged_in_account(self):
        res = self.post(current_password='Old-Pass-2026', username='tech', user_id=self.staff.pk,
                        id=self.staff.pk, target_user=self.staff.pk)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['username'][0]['code'], 'username_taken')
        self.staff.refresh_from_db()
        self.assertEqual(self.staff.username, 'tech')

    def test_a_staff_member_edits_their_own_account_only(self):
        self.client.force_login(self.staff)
        res = self.post(current_password='Old-Pass-2026', username='hijack')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['current_password'][0]['code'], 'wrong_current_password')
        self.boss.refresh_from_db()
        self.assertEqual(self.boss.username, 'wahdan')

        res = self.post(current_password='Tech-Pass-2026', username='tech-2')
        self.assertEqual(res.status_code, 200, res.content)
        self.staff.refresh_from_db()
        self.assertEqual(self.staff.username, 'tech-2')
        self.boss.refresh_from_db()
        self.assertEqual(self.boss.username, 'wahdan')

    def test_the_change_is_audited_without_the_password(self):
        self.post(current_password='Old-Pass-2026', username='wahdan-admin', password='Brand-New-2026',
                  confirm_password='Brand-New-2026')
        entry = AuditLog.objects.filter(action='account_update').order_by('-id').first()
        self.assertIsNotNone(entry)
        self.assertEqual(entry.username, 'wahdan-admin')
        self.assertEqual(entry.before, {'username': 'wahdan'})
        self.assertEqual(entry.after, {'username': 'wahdan-admin', 'password_changed': True})
        self.assertNotIn('Brand-New-2026', str(entry.before) + str(entry.after))
