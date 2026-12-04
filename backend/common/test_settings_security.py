import os
import subprocess
import sys
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parent.parent


def load(**env):
    code = (
        "import django,os;os.environ['DJANGO_SETTINGS_MODULE']='config.settings';"
        "from django.conf import settings as s;"
        "print(s.DEBUG,s.SESSION_COOKIE_SECURE,s.CSRF_COOKIE_SECURE,s.X_FRAME_OPTIONS)"
    )
    base = {k: v for k, v in os.environ.items() if k not in ('DEBUG', 'SECRET_KEY')}
    base.update(env)
    return subprocess.run([sys.executable, '-c', code], cwd=BACKEND, env=base,
                          capture_output=True, text=True)


class ProductionSettingsTests(SimpleTestCase):
    def test_debug_off_with_dev_secret_refuses_to_start(self):
        r = load(DEBUG='False')
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('SECRET_KEY', r.stderr)

    def test_debug_off_with_short_secret_refuses_to_start(self):
        self.assertNotEqual(load(DEBUG='False', SECRET_KEY='short').returncode, 0)

    def test_debug_off_with_real_secret_turns_cookies_secure(self):
        r = load(DEBUG='False', SECRET_KEY='x' * 64)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.split(), ['False', 'True', 'True', 'DENY'])

    def test_debug_on_keeps_local_dev_working(self):
        r = load(DEBUG='True')
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.split()[:3], ['True', 'False', 'False'])
