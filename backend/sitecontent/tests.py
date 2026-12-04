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
        with self.settings(CLOUDINARY_CLOUD_NAME='', CLOUDINARY_API_KEY='', CLOUDINARY_API_SECRET='', GALLERY_STORAGE='cloudinary'):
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


class CloudinaryBackendTests(APITestCase):
    def test_signature_is_sorted_params_plus_secret_sha1(self):
        import hashlib
        sig = storage._sign({'timestamp': 5, 'folder': 'f', 'transformation': 'c_limit,w_1'}, 'SECRET')
        expect = hashlib.sha1(b'folder=f&timestamp=5&transformation=c_limit,w_1SECRET').hexdigest()
        self.assertEqual(sig, expect)

    def test_upload_posts_signed_request_and_stores_only_ids_urls_dims(self):
        class F(io.BytesIO):
            name, content_type = 'a.png', 'image/png'
        body = {'public_id': 'wahdan-motors/gallery/x1', 'width': 4000, 'height': 3000, 'secure_url': 'https://orig'}
        resp = mock.Mock(status_code=200, json=lambda: body)
        with self.settings(CLOUDINARY_CLOUD_NAME='cn', CLOUDINARY_API_KEY='k', CLOUDINARY_API_SECRET='s'), \
                mock.patch.object(storage.requests, 'post', return_value=resp) as post:
            out = storage._cloudinary_upload(F(b'x'))
        sent = post.call_args.kwargs['data']
        self.assertEqual(sent['api_key'], 'k')
        self.assertNotIn('s', [v for k, v in sent.items() if k != 'folder' and v == 's'])
        self.assertNotIn('secret', str(sent).lower())
        self.assertEqual(out['public_id'], 'wahdan-motors/gallery/x1')
        self.assertEqual((out['width'], out['height']), (1600, 1200))
        self.assertTrue(out['url'].startswith('https://res.cloudinary.com/cn/image/upload/c_limit,w_1600,q_auto,f_auto/'))
        self.assertIn('f_auto', out['thumb_url'])

    def test_failed_upload_gives_arabic_error_not_a_crash(self):
        class F(io.BytesIO):
            name, content_type = 'a.png', 'image/png'
        resp = mock.Mock(status_code=401, json=lambda: {'error': {'message': 'bad'}})
        with self.settings(CLOUDINARY_CLOUD_NAME='cn', CLOUDINARY_API_KEY='k', CLOUDINARY_API_SECRET='s'), \
                mock.patch.object(storage.requests, 'post', return_value=resp):
            with self.assertRaises(storage.StorageError):
                storage._cloudinary_upload(F(b'x'))


class PublishSwitchTests(APITestCase):
    def setUp(self):
        self.admin = get_user_model().objects.create_superuser('boss', password='x')

    def test_default_off_blocks_indexing_and_reports_unpublished(self):
        res = self.client.get('/api/site-info/')
        self.assertIs(res.data['published'], False)
        self.assertEqual(res['X-Robots-Tag'], 'noindex, nofollow')
        self.assertNotIn('is_published', res.data['content'])

    def test_turning_on_allows_indexing(self):
        self.client.force_authenticate(self.admin)
        r = self.client.patch('/api/admin/site-content/', {'is_published': True}, format='json')
        self.assertEqual(r.status_code, 200)
        self.client.force_authenticate(None)
        res = self.client.get('/api/site-info/')
        self.assertIs(res.data['published'], True)
        self.assertNotIn('X-Robots-Tag', res)

    def test_staff_cannot_toggle(self):
        staff = get_user_model().objects.create_user('s', password='x', is_staff=True)
        self.client.force_authenticate(staff)
        self.assertEqual(self.client.patch('/api/admin/site-content/', {'is_published': True}, format='json').status_code, 403)


class SeoTests(APITestCase):
    def setUp(self):
        import tempfile, pathlib
        from django.conf import settings as dj
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        (self.tmp / 'index.html').write_text('<html><head><title>x</title></head><body></body></html>')
        import config.urls as cu
        self._old = cu.SPA_DIR
        cu.SPA_DIR = self.tmp
        self.admin = get_user_model().objects.create_superuser('boss', password='x')

    def tearDown(self):
        import config.urls as cu
        cu.SPA_DIR = self._old

    def test_robots_blocks_everything_until_published_then_points_to_sitemap(self):
        r = self.client.get('/robots.txt')
        self.assertEqual(r['Content-Type'].split(';')[0], 'text/plain')
        self.assertIn('Disallow: /\n', r.content.decode())
        self.client.force_authenticate(self.admin)
        self.client.patch('/api/admin/site-content/', {'is_published': True}, format='json')
        self.client.force_authenticate(None)
        body = self.client.get('/robots.txt').content.decode()
        self.assertIn('Allow: /', body)
        self.assertIn('Sitemap: https://testserver/sitemap.xml', body)
        self.assertIn('Disallow: /admin', body)

    def test_sitemap_lists_public_routes_only(self):
        r = self.client.get('/sitemap.xml')
        self.assertEqual(r['Content-Type'].split(';')[0], 'application/xml')
        body = r.content.decode()
        for p in ['/', '/services', '/booking', '/contact']:
            self.assertIn(f'<loc>https://testserver{p}</loc>', body)
        self.assertNotIn('admin', body)

    def test_each_route_has_its_own_title_description_and_jsonld(self):
        home = self.client.get('/').content.decode()
        svc = self.client.get('/services').content.decode()
        self.assertIn('<title>وهدان موتورز | ورشة صيانة سيارات</title>', home)
        self.assertIn('<title>خدمات الورشة | وهدان موتورز</title>', svc)
        self.assertIn('name="description"', svc)
        self.assertIn('property="og:title"', svc)
        self.assertIn('"@type": "AutoRepair"', home)
        self.assertIn('rel="canonical" href="https://testserver/services"', svc)

    def test_unknown_route_is_a_real_404_but_serves_the_app(self):
        r = self.client.get('/nope/nothing')
        self.assertEqual(r.status_code, 404)
        self.assertIn('الصفحة مش موجودة', r.content.decode())
        self.assertEqual(self.client.get('/contact').status_code, 200)
        self.assertEqual(self.client.get('/invoice/abc').status_code, 200)

    def test_admin_page_is_noindex_with_no_jsonld(self):
        body = self.client.get('/admin').content.decode()
        self.assertIn('name="robots" content="noindex, nofollow"', body)
        self.assertNotIn('ld+json', body)
