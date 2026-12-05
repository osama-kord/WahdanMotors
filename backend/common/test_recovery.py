from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.utils import timezone

from audit.models import AuditLog
from recovery import codes
from recovery.models import RecoveryCode

U = get_user_model()


class RecoveryBase(TestCase):
    def setUp(self):
        cache.clear()
        self.boss = U.objects.create_user('wahdan', password='Old-Pass-2026', is_staff=True, is_superuser=True)
        self.client.force_login(self.boss)

    def post(self, url, **payload):
        return self.client.post(url, payload, content_type='application/json')

    def issue_code(self, password='Old-Pass-2026'):
        res = self.post('/api/auth/recovery/issue/', current_password=password)
        self.assertEqual(res.status_code, 200, res.content)
        return res.json()['code']


class IssueTests(RecoveryBase):
    def test_status_requires_login(self):
        self.client.logout()
        self.assertEqual(self.client.get('/api/auth/recovery/').status_code, 401)

    def test_status_starts_without_a_code(self):
        res = self.client.get('/api/auth/recovery/')
        self.assertEqual(res.status_code, 200)
        self.assertFalse(res.json()['has_code'])

    def test_issue_requires_the_current_password(self):
        self.assertEqual(self.post('/api/auth/recovery/issue/').status_code, 400)
        res = self.post('/api/auth/recovery/issue/', current_password='nope-nope')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['current_password'][0]['code'], 'wrong_current_password')
        self.assertFalse(RecoveryCode.objects.exists())

    def test_issue_returns_a_grouped_code_and_stores_only_a_hash(self):
        code = self.issue_code()
        self.assertEqual(len(code.split('-')), 5)
        self.assertTrue(all(len(part) == 5 for part in code.split('-')))
        row = RecoveryCode.objects.get(user=self.boss)
        self.assertNotEqual(row.code_hash, code)
        self.assertNotIn(codes.normalize(code), row.code_hash)
        self.assertFalse(row.is_locked())
        self.assertEqual(self.client.get('/api/auth/recovery/').json()['has_code'], True)

    def test_issuing_again_replaces_the_old_code(self):
        first = self.issue_code()
        second = self.issue_code()
        self.assertNotEqual(first, second)
        row = RecoveryCode.objects.get(user=self.boss)
        self.assertFalse(codes.check(row, codes.normalize(first)))
        self.assertTrue(codes.check(row, codes.normalize(second)))


class ResetTests(RecoveryBase):
    def reset(self, **payload):
        return self.post('/api/auth/recovery/reset/', **payload)

    def test_the_whole_flow_works_and_issues_a_fresh_code(self):
        code = self.issue_code()
        res = self.reset(username='wahdan', code=code, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)
        new_code = res.json()['code']
        self.assertNotEqual(new_code, code)

        self.boss.refresh_from_db()
        self.assertTrue(self.boss.check_password('Brand-New-2026'))
        self.assertFalse(self.boss.check_password('Old-Pass-2026'))

        row = RecoveryCode.objects.get(user=self.boss)
        self.assertTrue(codes.check(row, codes.normalize(new_code)))
        self.assertIsNotNone(row.used_at)

    def test_the_used_code_cannot_be_used_again(self):
        code = self.issue_code()
        self.reset(username='wahdan', code=code, password='Brand-New-2026', confirm_password='Brand-New-2026')
        again = self.reset(username='wahdan', code=code, password='Another-Pass-2026',
                           confirm_password='Another-Pass-2026')
        self.assertEqual(again.status_code, 400)
        self.assertEqual(again.json()['errors']['code'][0]['code'], 'invalid_code')
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.check_password('Brand-New-2026'))

    def test_the_code_is_accepted_with_lowercase_and_spaces(self):
        code = self.issue_code()
        messy = ' ' + code.lower().replace('-', ' ') + ' '
        res = self.reset(username='WAHDAN', code=messy, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)

    def test_a_wrong_code_changes_nothing(self):
        code = self.issue_code()
        wrong = codes.format_code('A' * codes.LENGTH)
        res = self.reset(username='wahdan', code=wrong, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['code'][0]['code'], 'invalid_code')
        self.boss.refresh_from_db()
        self.assertTrue(self.boss.check_password('Old-Pass-2026'))
        self.assertEqual(RecoveryCode.objects.get(user=self.boss).failed_attempts, 1)
        self.assertTrue(codes.check(RecoveryCode.objects.get(user=self.boss), codes.normalize(code)))

    def test_an_unknown_username_gets_the_same_answer_as_a_wrong_code(self):
        self.issue_code()
        res = self.reset(username='nobody-here', code='A' * 25, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['code'][0]['code'], 'invalid_code')

    def test_five_wrong_codes_lock_the_account_temporarily(self):
        self.issue_code()
        wrong = codes.format_code('A' * codes.LENGTH)
        for _ in range(codes.MAX_FAILED):
            res = self.reset(username='wahdan', code=wrong, password='Brand-New-2026',
                             confirm_password='Brand-New-2026')
            self.assertEqual(res.status_code, 400)
        row = RecoveryCode.objects.get(user=self.boss)
        self.assertTrue(row.is_locked())
        self.assertEqual(AuditLog.objects.filter(action='recovery_lock').count(), 1)

        # حتى الكود الصح مرفوض لحد ما القفل يخلص
        res = self.reset(username='wahdan', code=wrong, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 429)
        self.assertIn('retry_after', res.json())

        # بعد ما القفل يخلص بيشتغل تاني
        row.locked_until = timezone.now() - timedelta(minutes=1)
        row.save(update_fields=['locked_until'])
        res = self.reset(username='wahdan', code=wrong, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 400)

    def test_too_many_attempts_from_one_ip_are_blocked(self):
        for _ in range(codes.IP_MAX_ATTEMPTS):
            self.reset(username='nobody-here', code='A' * 25, password='Brand-New-2026',
                       confirm_password='Brand-New-2026')
        res = self.reset(username='wahdan', code='A' * 25, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 429)

    def test_weak_password_is_refused_and_the_code_survives(self):
        code = self.issue_code()
        res = self.reset(username='wahdan', code=code, password='12345678', confirm_password='12345678', lang='ar')
        self.assertEqual(res.status_code, 400)
        found = [e['code'] for e in res.json()['errors']['password']]
        self.assertIn('password_entirely_numeric', found)
        self.assertTrue(codes.check(RecoveryCode.objects.get(user=self.boss), codes.normalize(code)))

        ok = self.reset(username='wahdan', code=code, password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(ok.status_code, 200, ok.content)

    def test_confirmation_must_match(self):
        code = self.issue_code()
        res = self.reset(username='wahdan', code=code, password='Brand-New-2026',
                         confirm_password='Brand-New-2027')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password_mismatch', [e['code'] for e in res.json()['errors']['password']])

    def test_the_new_password_must_differ_from_the_old_one(self):
        code = self.issue_code()
        res = self.reset(username='wahdan', code=code, password='Old-Pass-2026',
                         confirm_password='Old-Pass-2026')
        self.assertEqual(res.status_code, 400)
        self.assertIn('password_unchanged', [e['code'] for e in res.json()['errors']['password']])

    def test_a_non_staff_account_cannot_reset(self):
        outsider = U.objects.create_user('outsider', password='Outsider-2026')
        codes.issue(outsider)
        res = self.reset(username='outsider', code='A' * 25, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()['errors']['code'][0]['code'], 'invalid_code')

    def test_other_sessions_are_logged_out_after_a_reset(self):
        code = self.issue_code()
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 200)
        res = self.reset(username='wahdan', code=code, password='Brand-New-2026',
                         confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(self.client.get('/api/auth/me/').status_code, 401)


class AccountScreenCodeTests(RecoveryBase):
    def test_changing_the_password_from_the_account_screen_returns_a_working_code(self):
        res = self.post('/api/auth/account/', current_password='Old-Pass-2026',
                        password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(res.status_code, 200, res.content)
        code = res.json()['recovery_code']
        self.assertTrue(code)
        row = RecoveryCode.objects.get(user=self.boss)
        self.assertTrue(codes.check(row, codes.normalize(code)))

        self.client.logout()
        reset = self.post('/api/auth/recovery/reset/', username='wahdan', code=code,
                          password='Third-Pass-2026', confirm_password='Third-Pass-2026')
        self.assertEqual(reset.status_code, 200, reset.content)

    def test_changing_only_the_username_does_not_touch_the_code(self):
        first = self.issue_code()
        res = self.post('/api/auth/account/', current_password='Old-Pass-2026', username='wahdan-admin')
        self.assertEqual(res.status_code, 200, res.content)
        self.assertIsNone(res.json()['recovery_code'])
        self.assertTrue(codes.check(RecoveryCode.objects.get(user=self.boss), codes.normalize(first)))


class AuditTests(RecoveryBase):
    def test_the_events_are_audited_without_the_code(self):
        code = self.issue_code()
        self.assertEqual(AuditLog.objects.filter(action='recovery_issue').count(), 1)
        self.reset = lambda **kw: self.post('/api/auth/recovery/reset/', **kw)
        self.reset(username='wahdan', code='A' * 25, password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(AuditLog.objects.filter(action='recovery_failed').count(), 1)
        self.reset(username='wahdan', code=code, password='Brand-New-2026', confirm_password='Brand-New-2026')
        self.assertEqual(AuditLog.objects.filter(action='recovery_reset').count(), 1)

        everything = ' '.join(str([e.before, e.after, e.object_label]) for e in AuditLog.objects.all())
        self.assertNotIn(code, everything)
        self.assertNotIn(codes.normalize(code), everything)
