from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from .models import Service

# Create your tests here.


class AdminServiceActiveFlagTests(APITestCase):
    def test_admin_list_returns_is_active_but_public_list_does_not(self):
        User = get_user_model()
        staff = User.objects.create_user('svcstaff', password='x', is_staff=True, is_superuser=True)
        Service.objects.create(name_ar='خدمة', name_en='Svc', duration_minutes=30, price=100, is_active=True)
        Service.objects.create(name_ar='موقوفة', name_en='Off', duration_minutes=30, price=100, is_active=False)
        self.client.force_authenticate(staff)
        rows = self.client.get('/api/admin/services/').json()
        self.assertEqual(sorted(r['is_active'] for r in rows), [False, True])
        self.client.force_authenticate(None)
        public = self.client.get('/api/services/').json()
        self.assertEqual(len(public), 1)
        self.assertNotIn('is_active', public[0])
