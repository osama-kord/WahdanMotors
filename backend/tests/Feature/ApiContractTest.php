<?php

namespace Tests\Feature;

use App\Models\Customer;
use App\Models\Favorite;
use App\Models\GalleryItem;
use App\Models\Location;
use App\Models\PasswordResetCode;
use App\Models\Service;
use App\Models\User;
use App\Models\WorkshopSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ApiContractTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withHeader('Accept-Language', 'ar');

        config([
            'services.callmebot.apikey' => '',
            'services.whatsapp.api_url' => '',
            'services.whatsapp.token' => '',
        ]);

        // مواعيد عمل مفتوحة كل يوم عشان اختبارات الحجز ما تتأثرش بيوم الأسبوع
        $settings = WorkshopSettings::getSolo();
        $settings->hours = collect(range(0, 6))
            ->map(fn ($day) => ['day' => $day, 'closed' => false, 'open' => '09:00', 'close' => '18:00'])
            ->all();
        $settings->save();
    }

    private function makeUser(string $role, string $username): User
    {
        return User::create([
            'name' => $username,
            'username' => $username,
            'email' => $username.'@test.com',
            'role' => $role,
            'password' => 'password123',
        ]);
    }

    private function makeService(array $overrides = []): Service
    {
        return Service::create(array_merge([
            'name_ar' => 'خدمة',
            'name_en' => 'Service',
            'description_ar' => '',
            'description_en' => '',
            'duration_minutes' => 30,
            'price' => 350,
            'is_active' => true,
            'sort_order' => 0,
        ], $overrides));
    }

    public function test_public_services_returns_only_active_ordered_plain_array(): void
    {
        $late = $this->makeService(['name_ar' => 'متأخرة', 'sort_order' => 2]);
        $early = $this->makeService(['name_ar' => 'مبكرة', 'sort_order' => 1]);
        $this->makeService(['name_ar' => 'مخفية', 'is_active' => false]);

        $response = $this->getJson('/api/services/');

        $response->assertOk()
            ->assertJsonCount(2)
            ->assertJsonPath('0.id', $early->id)
            ->assertJsonPath('0.price', '350.00')
            ->assertJsonPath('0.is_active', true)
            ->assertJsonPath('1.id', $late->id);
    }

    public function test_gallery_video_embed_url_conversion(): void
    {
        GalleryItem::create([
            'kind' => 'video',
            'title_ar' => 'فيديو',
            'title_en' => 'Video',
            'video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            'is_active' => true,
        ]);
        GalleryItem::create([
            'kind' => 'video',
            'title_ar' => 'مخفي',
            'video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            'is_active' => false,
        ]);

        $this->getJson('/api/gallery/')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.embed_url', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ')
            ->assertJsonPath('0.image', null);
    }

    public function test_location_embed_url_from_coordinates(): void
    {
        Location::create([
            'name_ar' => 'ورشة',
            'address_ar' => 'القاهرة',
            'latitude' => 30.0444,
            'longitude' => 31.2357,
            'is_active' => true,
        ]);

        $this->getJson('/api/locations/')
            ->assertOk()
            ->assertJsonPath('0.embed_url', 'https://maps.google.com/maps?q=30.044400,31.235700&z=15&output=embed')
            ->assertJsonPath('0.latitude', '30.044400');
    }

    public function test_csrf_endpoint_and_login_flow_with_staff_permissions(): void
    {
        $staff = $this->makeUser('staff', 'staff1');

        $this->getJson('/api/auth/csrf/')
            ->assertOk()
            ->assertJsonStructure(['csrfToken']);

        $this->postJson('/api/auth/login/', ['username' => 'staff1', 'password' => 'wrong'])
            ->assertStatus(400)
            ->assertJsonPath('detail', 'بيانات الدخول غير صحيحة');

        $this->postJson('/api/auth/login/', ['username' => 'staff1', 'password' => 'password123'])
            ->assertOk()
            ->assertJsonPath('role', 'staff');

        $this->getJson('/api/auth/me/')
            ->assertOk()
            ->assertJsonPath('username', 'staff1')
            ->assertJsonPath('role', 'staff')
            ->assertJsonPath('permissions', \App\Support\Permissions::STAFF_DEFAULT);

        // Staff can list customers but cannot manage services (admin only)
        $this->getJson('/api/admin/customers/')->assertOk()->assertJson([]);
        $this->postJson('/api/admin/services/', ['name_ar' => 'ممنوعة'])
            ->assertStatus(403)
            ->assertJsonPath('detail', 'حسابك مالوش صلاحية على القسم ده. اطلبها من مدير الموقع.');

        $this->postJson('/api/auth/logout/')->assertOk();
        $this->getJson('/api/auth/me/')->assertStatus(401);

        $this->assertNotNull($staff->fresh());
    }

    public function test_booking_create_validation_and_admin_update(): void
    {
        $service = $this->makeService();
        $tomorrow = Carbon::today()->addDay()->toDateString();
        $yesterday = Carbon::today()->subDay()->toDateString();

        $response = $this->postJson('/api/bookings/', [
            'service' => (string) $service->id,
            'preferred_date' => $tomorrow,
            'preferred_time' => '14:30',
            'customer_name' => 'عميل تجريبي',
            'phone' => '0100 123-4567',
            'car_type' => 'Hyundai',
            'car_model' => 'Elantra',
            'plate_number' => 'ABC123',
            'notes' => '',
        ]);

        $response->assertStatus(201)
            ->assertJsonPath('phone', '01001234567')
            ->assertJsonPath('preferred_date', $tomorrow)
            ->assertJsonPath('preferred_time', '14:30:00')
            ->assertJsonPath('status', 'pending')
            ->assertJsonPath('service_name_ar', 'خدمة');

        $this->postJson('/api/bookings/', [
            'service' => $service->id,
            'preferred_date' => $tomorrow,
            'preferred_time' => '10:00',
            'customer_name' => 'x',
            'phone' => '123',
            'car_type' => 'a',
            'car_model' => 'b',
        ])->assertStatus(400)
            ->assertJsonPath('phone.0', 'رقم الهاتف غير صحيح');

        $this->postJson('/api/bookings/', [
            'service' => $service->id,
            'preferred_date' => $yesterday,
            'preferred_time' => '10:00',
            'customer_name' => 'x',
            'phone' => '01001234567',
            'car_type' => 'a',
            'car_model' => 'b',
        ])->assertStatus(400)
            ->assertJsonPath('preferred_date.0', 'لا يمكن الحجز في تاريخ سابق');

        $admin = $this->makeUser('admin', 'admin1');
        $bookingId = $response->json('id');

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings/')
            ->assertOk()
            ->assertJsonPath('count', 1)
            ->assertJsonPath('results.0.id', $bookingId);

        $this->actingAs($admin)
            ->patchJson('/api/admin/bookings/'.$bookingId.'/', ['status' => 'confirmed'])
            ->assertOk()
            ->assertJsonPath('status', 'confirmed');

        $this->actingAs($admin)
            ->getJson('/api/admin/bookings/?status=pending')
            ->assertOk()
            ->assertJsonPath('count', 0);
    }

    public function test_customers_favorites_and_reminders(): void
    {
        $staff = $this->makeUser('staff', 'staff2');
        $yesterday = Carbon::today()->subDay()->toDateString();

        $this->actingAs($staff)->postJson('/api/bookings/', [])->assertStatus(400);

        $customer = $this->actingAs($staff)->postJson('/api/admin/customers/', [
            'name' => 'محمد علي',
            'phone' => '01001234567',
            'notes' => '',
        ])->assertStatus(201)
            ->assertJsonPath('phone_kind', 'mobile')
            ->assertJsonPath('vehicle_count', 0);

        // العربية بقت سجل منفصل، والتذكير بيتبني عليها
        $vehicle = $this->actingAs($staff)->postJson('/api/admin/vehicles/', [
            'customer' => $customer->json('id'),
            'make' => 'Kia',
            'model' => 'Cerato',
            'plate_number' => 'XYZ1',
            'next_maintenance_date' => $yesterday,
        ])->assertStatus(201);

        $this->actingAs($staff)
            ->getJson('/api/admin/reminders/?days=30')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $vehicle->json('id'))
            ->assertJsonPath('0.customer_id', $customer->json('id'))
            ->assertJsonPath('0.overdue', true);

        $this->actingAs($staff)
            ->getJson('/api/admin/customers/?search=محمد')
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.vehicles.0.plate_number', 'XYZ1');

        $this->actingAs($staff)
            ->patchJson('/api/admin/customers/'.$customer->json('id').'/', ['is_favorite' => true])
            ->assertOk()
            ->assertJsonPath('is_favorite', true);

        $this->actingAs($staff)
            ->getJson('/api/admin/customers/?favorite=1')
            ->assertOk()
            ->assertJsonCount(1);

        $favorite = $this->actingAs($staff)->postJson('/api/favorites/', [
            'name' => 'سارة',
            'phone' => '01098765432',
            'car_type' => 'Toyota',
            'car_model' => 'Corolla',
            'plate_number' => '',
            'notes' => '',
        ])->assertStatus(201);

        $this->actingAs($staff)
            ->patchJson('/api/favorites/'.$favorite->json('id').'/', ['notes' => 'ملحوظة'])
            ->assertOk()
            ->assertJsonPath('notes', 'ملحوظة');

        $this->assertDatabaseHas('customers', ['id' => $customer->json('id')]);
        $this->assertDatabaseHas('favorites', ['id' => $favorite->json('id')]);
        $this->assertInstanceOf(Customer::class, Customer::first());
        $this->assertInstanceOf(Favorite::class, Favorite::first());
    }

    public function test_gallery_upload_patch_and_delete(): void
    {
        Storage::fake('uploads');
        $admin = $this->makeUser('admin', 'admin2');

        $response = $this->actingAs($admin)->post('/api/admin/gallery/', [
            'kind' => 'photo',
            'title_ar' => 'صورة',
            'title_en' => 'Photo',
            'video_url' => '',
            'is_active' => 'true',
            'sort_order' => '99',
            'image' => UploadedFile::fake()->image('test.jpg'),
        ]);

        $response->assertStatus(201);
        $image = $response->json('image');
        $this->assertStringStartsWith('/uploads/gallery/', $image);
        Storage::disk('uploads')->assertExists(substr($image, strlen('/uploads/')));

        $id = $response->json('id');
        $this->actingAs($admin)->patch('/api/admin/gallery/'.$id.'/', [
            'kind' => 'photo',
            'title_ar' => 'صورة',
            'title_en' => 'Edited',
            'video_url' => '',
            'is_active' => 'false',
            'sort_order' => '99',
        ])->assertOk()
            ->assertJsonPath('title_en', 'Edited')
            ->assertJsonPath('is_active', false);

        $this->actingAs($admin)->deleteJson('/api/admin/gallery/'.$id.'/')
            ->assertOk();
        $this->assertDatabaseMissing('gallery_items', ['id' => $id]);
    }

    public function test_youtube_link_formats_produce_working_embed_urls(): void
    {
        $expected = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';

        $urls = [
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
            'https://www.youtube.com/watch?time_continue=3&v=dQw4w9WgXcQ',
            'http://youtube.com/watch?v=dQw4w9WgXcQ&list=PL123',
            'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
            'https://music.youtube.com/watch?v=dQw4w9WgXcQ',
            'https://youtu.be/dQw4w9WgXcQ',
            'https://youtu.be/dQw4w9WgXcQ?si=abc123',
            'https://www.youtube.com/shorts/dQw4w9WgXcQ',
            'https://www.youtube.com/live/dQw4w9WgXcQ?feature=share',
            'https://www.youtube.com/embed/dQw4w9WgXcQ',
            'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
            'www.youtube.com/watch?v=dQw4w9WgXcQ',
            'dQw4w9WgXcQ',
        ];

        foreach ($urls as $url) {
            $this->assertSame($expected, GalleryItem::videoEmbedUrl($url), $url);
        }

        $this->assertSame('', GalleryItem::videoEmbedUrl('https://example.com/video'));
        $this->assertSame('', GalleryItem::videoEmbedUrl('https://www.youtube.com/watch?v=short'));
        $this->assertSame('', GalleryItem::videoEmbedUrl(''));
    }

    public function test_video_with_unsupported_url_is_rejected_and_valid_watch_url_opens(): void
    {
        $admin = $this->makeUser('admin', 'admin4');

        $this->actingAs($admin)->postJson('/api/admin/gallery/', [
            'kind' => 'video',
            'title_ar' => 'رابط غلط',
            'video_url' => 'https://example.com/not-a-video',
        ])->assertStatus(400)
            ->assertJsonStructure(['video_url']);

        $created = $this->actingAs($admin)->postJson('/api/admin/gallery/', [
            'kind' => 'video',
            'title_ar' => 'فيديو صالح',
            'title_en' => 'Valid video',
            'video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s',
            'is_active' => true,
            'sort_order' => 50,
        ])->assertStatus(201)
            ->assertJsonPath('embed_url', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');

        $publicItem = collect($this->getJson('/api/gallery/')->json())
            ->firstWhere('id', $created->json('id'));
        $this->assertNotNull($publicItem);
        $this->assertSame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $publicItem['embed_url']);
    }

    public function test_forgot_password_sends_code_only_for_registered_email(): void
    {
        $this->makeUser('admin', 'admin');

        $this->postJson('/api/auth/forgot-password/', ['email' => 'admin@test.com'])
            ->assertOk()
            ->assertJsonStructure(['detail']);

        $this->assertDatabaseHas('password_reset_codes', ['email' => 'admin@test.com']);

        // Unknown email: same generic response, no code row, no enumeration
        $this->postJson('/api/auth/forgot-password/', ['email' => 'nobody@test.com'])
            ->assertOk()
            ->assertJsonStructure(['detail']);
        $this->assertDatabaseMissing('password_reset_codes', ['email' => 'nobody@test.com']);
    }

    public function test_reset_by_email_code_using_username(): void
    {
        $this->makeUser('admin', 'boss');
        $email = 'boss@test.com';

        // Requesting by username stores the code under the account email
        $this->postJson('/api/auth/forgot-password/', ['login' => 'BOSS'])->assertOk();
        $this->assertDatabaseHas('password_reset_codes', ['email' => $email]);

        PasswordResetCode::where('email', $email)->update(['code_hash' => Hash::make('123456')]);

        $token = $this->postJson('/api/auth/verify-reset-code/', ['login' => 'boss', 'code' => '123456'])
            ->assertOk()
            ->json('reset_token');

        // Weak password is rejected with the shared rules
        $this->postJson('/api/auth/reset-password/', [
            'login' => 'boss', 'reset_token' => $token,
            'password' => '12345678', 'confirm_password' => '12345678',
        ])->assertStatus(400)->assertJsonStructure(['errors' => ['password']]);

        $this->postJson('/api/auth/reset-password/', [
            'login' => 'boss', 'reset_token' => $token,
            'password' => 'Wahdan.Test@2027', 'confirm_password' => 'Wahdan.Test@2027',
        ])->assertOk()->assertJsonPath('username', 'boss');

        $this->postJson('/api/auth/login/', ['username' => 'boss', 'password' => 'Wahdan.Test@2027'])
            ->assertOk();
    }

    public function test_reset_by_code_signs_in(): void
    {
        $this->makeUser('admin', 'chief');

        $this->postJson('/api/auth/forgot-password/', ['login' => 'chief'])->assertOk();
        PasswordResetCode::where('email', 'chief@test.com')->update(['code_hash' => Hash::make('654321')]);
        $token = $this->postJson('/api/auth/verify-reset-code/', ['login' => 'chief', 'code' => '654321'])->json('reset_token');

        $this->postJson('/api/auth/reset-password/', [
            'login' => 'chief', 'reset_token' => $token,
            'password' => 'Wahdan.Chief@2027', 'confirm_password' => 'Wahdan.Chief@2027',
        ])->assertOk()->assertJsonPath('logged_in', true);

        $this->getJson('/api/auth/me/')->assertOk()->assertJsonPath('username', 'chief');
    }

    public function test_reset_accepts_the_current_password(): void
    {
        $same = 'Kj7!vextorQ';
        $user = User::create(['name' => 'Owner', 'username' => 'lead', 'email' => 'owner4@test.com', 'role' => 'admin', 'password' => $same]);

        // بكود الإيميل: كتب نفس كلمة المرور من غير ما يعرف، فبيدخل عادي
        PasswordResetCode::create(['email' => 'owner4@test.com', 'code_hash' => Hash::make('654321'), 'expires_at' => now()->addMinutes(10), 'attempts' => 0]);
        $token = $this->postJson('/api/auth/verify-reset-code/', ['login' => 'lead', 'code' => '654321'])->json('reset_token');
        $this->postJson('/api/auth/reset-password/', [
            'login' => 'lead', 'reset_token' => $token, 'password' => $same, 'confirm_password' => $same,
        ])->assertOk()->assertJsonPath('logged_in', true);

        // بكود الاستعادة
        [, $code] = \App\Support\RecoveryCodes::issue($user->fresh());
        $this->postJson('/api/auth/recovery/reset/', [
            'username' => 'lead', 'code' => $code, 'password' => $same, 'confirm_password' => $same,
        ])->assertOk();

        // من «حسابي» لسه لازم تكون مختلفة
        $this->postJson('/api/auth/login/', ['username' => 'lead', 'password' => $same])->assertOk();
        $this->postJson('/api/auth/account/', [
            'current_password' => $same, 'password' => $same, 'confirm_password' => $same,
        ])->assertStatus(400)->assertJsonPath('errors.password.0.code', 'password_unchanged');
    }

    public function test_account_email_can_be_changed(): void
    {
        $admin = $this->makeUser('admin', 'owner');
        $this->makeUser('staff', 'other');

        $this->actingAs($admin)->getJson('/api/auth/account/')
            ->assertOk()->assertJsonPath('email', 'owner@test.com');

        $this->actingAs($admin)->postJson('/api/auth/account/', [
            'current_password' => 'password123', 'username' => 'owner', 'email' => 'other@test.com',
        ])->assertStatus(400)->assertJsonPath('errors.email.0.code', 'email_taken');

        $this->actingAs($admin)->postJson('/api/auth/account/', [
            'current_password' => 'password123', 'username' => 'owner', 'email' => 'not-an-email',
        ])->assertStatus(400)->assertJsonPath('errors.email.0.code', 'email_invalid');

        $this->actingAs($admin)->postJson('/api/auth/account/', [
            'current_password' => 'password123', 'username' => 'owner', 'email' => 'New.Owner@Gmail.com',
        ])->assertOk()->assertJsonPath('email', 'new.owner@gmail.com');

        $this->assertSame('new.owner@gmail.com', $admin->fresh()->email);
    }

    public function test_reset_password_full_code_flow(): void
    {
        $admin = $this->makeUser('admin', 'admin9');
        $email = 'admin9@test.com';

        PasswordResetCode::create([
            'email' => $email,
            'code_hash' => Hash::make('042069'),
            'expires_at' => Carbon::now()->addMinutes(10),
            'attempts' => 0,
        ]);

        // Wrong code increments attempts and is rejected
        $this->postJson('/api/auth/verify-reset-code/', ['email' => $email, 'code' => '999999'])
            ->assertStatus(400);
        $this->assertSame(1, PasswordResetCode::where('email', $email)->first()->attempts);

        // Correct code issues a reset token and burns the code
        $verify = $this->postJson('/api/auth/verify-reset-code/', ['email' => $email, 'code' => '042069'])
            ->assertOk()
            ->assertJsonStructure(['reset_token', 'expires_in']);
        $token = $verify->json('reset_token');
        $this->assertNotEmpty($token);
        $this->assertNull(PasswordResetCode::where('email', $email)->first()->code_hash);

        // The same code cannot be verified twice
        $this->postJson('/api/auth/verify-reset-code/', ['email' => $email, 'code' => '042069'])
            ->assertStatus(400);

        // Mismatched confirmation is rejected
        $this->postJson('/api/auth/reset-password/', [
            'email' => $email,
            'reset_token' => $token,
            'password' => 'newpassword123',
            'password_confirmation' => 'different123',
        ])->assertStatus(400);

        // Correct reset works once...
        $this->postJson('/api/auth/reset-password/', [
            'email' => $email,
            'reset_token' => $token,
            'password' => 'newpassword123',
            'password_confirmation' => 'newpassword123',
        ])->assertOk()->assertJsonPath('ok', true);

        $this->assertDatabaseMissing('password_reset_codes', ['email' => $email]);

        // ...and the token cannot be reused
        $this->postJson('/api/auth/reset-password/', [
            'email' => $email,
            'reset_token' => $token,
            'password' => 'anotherpassword1',
            'password_confirmation' => 'anotherpassword1',
        ])->assertStatus(400);

        // Old password rejected, new password logs in
        $this->postJson('/api/auth/login/', ['username' => 'admin9', 'password' => 'password123'])
            ->assertStatus(400);
        $this->postJson('/api/auth/login/', ['username' => 'admin9', 'password' => 'newpassword123'])
            ->assertOk()
            ->assertJsonPath('role', 'admin');

        $this->assertNotNull($admin->fresh());
    }

    public function test_expired_reset_code_is_rejected(): void
    {
        $this->makeUser('admin', 'admin10');
        PasswordResetCode::create([
            'email' => 'admin10@test.com',
            'code_hash' => Hash::make('123456'),
            'expires_at' => Carbon::now()->subMinute(),
            'attempts' => 0,
        ]);

        $this->postJson('/api/auth/verify-reset-code/', [
            'email' => 'admin10@test.com',
            'code' => '123456',
        ])->assertStatus(400);
    }

    public function test_register_is_closed_to_public(): void
    {
        // التسجيل العام مقفول (نفس نسخة GitHub): الحسابات بتتعمل من إدارة الورشة فقط
        $this->postJson('/api/auth/register/', [
            'username' => 'newstaff',
            'email' => 'newstaff@test.com',
            'phone' => '01001112233',
            'password' => 'password123',
        ])->assertStatus(403)
            ->assertJsonPath('detail', 'التسجيل العام مقفول. الحسابات بتتعمل من إدارة المركز فقط.');

        $this->assertDatabaseMissing('users', ['username' => 'newstaff']);
    }

    public function test_admin_toggle_service_active(): void
    {
        $admin = $this->makeUser('admin', 'admin3');
        $service = $this->makeService();

        $this->actingAs($admin)
            ->patchJson('/api/admin/services/'.$service->id.'/', ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('is_active', false);

        $this->getJson('/api/services/')
            ->assertOk()
            ->assertJsonCount(0);
    }
}
