import io
from unittest import mock

from PIL import Image

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APITestCase

from services import storage
from services.models import GalleryItem
from workshop.models import WorkshopSettings

CLAIMS = ['أحدث الأجهزة', 'أجهزة حديثة', 'قطع غيار أصلية', 'ورشة صيانة معتمدة']
OWNER_COPY = ['لوحة إدارة', 'تذكيرات صيانة للعملاء', 'سجل عملاء']

def _png():
    buf = io.BytesIO()
    Image.new('RGB', (4, 4), 'red').save(buf, 'PNG')
    return buf.getvalue()


PNG = _png()


class SiteContentTests(APITestCase):
    def setUp(self):
        User = get_user_model()
        self.admin = User.objects.create_superuser('boss', password='x')
        self.staff = User.objects.create_user('staff', password='x', is_staff=True)

    def test_public_site_info_has_content_hours_and_no_unverified_claims(self):
        res = self.client.get('/api/site-info/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data['opening_hours']), 7)
        content = res.data['content']
        text = str(content)
        for phrase in OWNER_COPY:
            self.assertNotIn(phrase, text)
        self.assertNotIn('أحدث الأجهزة', text)
        self.assertNotIn('أجهزة حديثة', text)
        self.assertNotIn('ورشة صيانة معتمدة', text)
        self.assertNotIn('فنيين معتمدين', text)
        self.assertNotIn('قطع غيار أصلية', text)
        self.assertNotIn('Certified', text)
        self.assertNotIn('Genuine', text)
        self.assertEqual(len(content['why_cards']), 4)
        self.assertEqual(len(content['steps']), 4)

    def test_default_hours_follow_workshop_settings(self):
        row = WorkshopSettings.get_solo()
        res = self.client.get('/api/site-info/')
        days = {h['day'] for h in res.data['opening_hours'] if not h['closed']}
        self.assertEqual(days, {int(d) for d in row.day_list})

    def test_admin_only_can_edit(self):
        self.assertEqual(self.client.get('/api/admin/site-content/').status_code, 403)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.patch('/api/admin/site-content/', {}, format='json').status_code, 403)

    def test_admin_edit_shows_on_public_endpoint(self):
        self.client.force_authenticate(self.admin)
        res = self.client.patch('/api/admin/site-content/', {
            'phone': '01012345678', 'whatsapp': '01112345678', 'hero_title_ar': 'أهلاً بيك',
            'steps': [{'ar': 'خطوة واحدة', 'en': ''}],
        }, format='json')
        self.assertEqual(res.status_code, 200, res.data)
        self.client.force_authenticate(None)
        pub = self.client.get('/api/site-info/').data
        self.assertEqual(pub['phone'], '+201012345678')
        self.assertEqual(pub['whatsapp'], '+201112345678')
        self.assertEqual(pub['content']['hero_title_ar'], 'أهلاً بيك')
        self.assertEqual(pub['content']['steps'], [{'ar': 'خطوة واحدة', 'en': ''}])

    def test_validation(self):
        self.client.force_authenticate(self.admin)
        bad_phone = self.client.patch('/api/admin/site-content/', {'phone': '123'}, format='json')
        self.assertEqual(bad_phone.status_code, 400)
        hours = [{'day': d, 'closed': False, 'open': '18:00', 'close': '09:00'} for d in range(7)]
        self.assertEqual(self.client.patch('/api/admin/site-content/', {'hours': hours}, format='json').status_code, 400)
        self.assertEqual(self.client.patch('/api/admin/site-content/', {'hours': hours[:3]}, format='json').status_code, 400)
        no_ar = self.client.patch('/api/admin/site-content/', {'steps': [{'ar': '', 'en': 'x'}]}, format='json')
        self.assertEqual(no_ar.status_code, 400)
        self.assertEqual(self.client.patch('/api/admin/site-content/', {'hero_title_ar': ' '}, format='json').status_code, 400)


class GalleryStorageTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_superuser('boss', password='x')
        self.client.force_authenticate(self.admin)

    def _post(self):
        return self.client.post('/api/admin/gallery/', {
            'kind': 'photo', 'title_ar': 'شغل', 'image': SimpleUploadedFile('a.png', PNG, 'image/png'),
        }, format='multipart')

    def test_upload_refused_with_clear_message_until_a_provider_is_wired(self):
        res = self._post()
        self.assertEqual(res.status_code, 400)
        self.assertIn('مش متفعّل', str(res.data['image']))
        self.assertEqual(GalleryItem.objects.count(), 0)

    def test_public_gallery_empty_and_ignores_photos_without_a_url(self):
        GalleryItem.objects.create(kind='photo', title_ar='بدون رابط')
        self.assertEqual(self.client.get('/api/gallery/').data, [])

    def test_upload_stores_provider_data_not_a_file(self):
        fake = {'public_id': 'wm/abc', 'url': 'https://cdn.example/abc.webp',
                'thumb_url': 'https://cdn.example/abc_t.webp', 'width': 1600, 'height': 900}
        with mock.patch.object(storage, 'BACKENDS', {'fake': (lambda f: fake, lambda pid: None)}), \
                self.settings(GALLERY_STORAGE='fake'):
            res = self._post()
        self.assertEqual(res.status_code, 201, res.data)
        item = GalleryItem.objects.get()
        self.assertEqual((item.public_id, item.url, item.width, item.height), ('wm/abc', fake['url'], 1600, 900))
        pub = self.client.get('/api/gallery/').data
        self.assertEqual(len(pub), 1)
        self.assertEqual(pub[0]['url'], fake['url'])

    def test_delete_calls_provider(self):
        item = GalleryItem.objects.create(kind='photo', title_ar='x', public_id='wm/z', url='https://cdn.example/z.webp')
        deleted = []
        with mock.patch.object(storage, 'BACKENDS', {'fake': (None, deleted.append)}), self.settings(GALLERY_STORAGE='fake'):
            res = self.client.delete(f'/api/admin/gallery/{item.id}/')
        self.assertEqual(res.status_code, 204)
        self.assertEqual(deleted, ['wm/z'])

    def test_rejects_non_image_type(self):
        res = self.client.post('/api/admin/gallery/', {
            'kind': 'photo', 'title_ar': 'x', 'image': SimpleUploadedFile('a.txt', b'hi', 'text/plain')}, format='multipart')
        self.assertEqual(res.status_code, 400)

    def test_video_item_needs_no_image(self):
        res = self.client.post('/api/admin/gallery/', {
            'kind': 'video', 'title_ar': 'فيديو', 'video_url': 'https://youtu.be/dQw4w9WgXcQ'}, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        self.assertEqual(len(self.client.get('/api/gallery/').data), 1)
