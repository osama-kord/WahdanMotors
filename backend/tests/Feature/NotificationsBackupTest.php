<?php

namespace Tests\Feature;

use App\Models\Booking;
use App\Models\Service;
use App\Models\User;
use App\Services\Backup;
use App\Support\AppSettings;

use Illuminate\Http\Client\Request as HttpRequest;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class NotificationsBackupTest extends TestCase
{
    // مش RefreshDatabase: VACUUM INTO ممنوع جوّه transaction. كل تيست بياخد داتابيز جديدة في الذاكرة.
    protected function setUp(): void
    {
        parent::setUp();
        $this->artisan('migrate');
    }

    private const TOKEN = '123456:ABCdefGHIjklMNOpqrSTUvwxYZ_0123';

    private function user(string $role): User
    {
        return User::create([
            'name' => $role, 'username' => $role, 'email' => $role.'@test.com',
            'role' => $role, 'password' => 'Str0ng!Initial9',
        ]);
    }

    private function fakeTelegram(array $updates = []): void
    {
        Http::fake([
            'api.telegram.org/*/getMe' => Http::response(['ok' => true, 'result' => ['username' => 'WahdanBot']]),
            'api.telegram.org/*/getUpdates' => Http::sequence()
                ->push(['ok' => true, 'result' => []])
                ->push(['ok' => true, 'result' => $updates]),
            'api.telegram.org/*/sendMessage' => Http::response(['ok' => true, 'result' => []]),
        ]);
    }

    public function test_only_admins_manage_notifications_and_backups(): void
    {
        $this->getJson('/api/admin/notifications/')->assertForbidden();
        $staff = $this->user('staff');
        $this->actingAs($staff)->getJson('/api/admin/notifications/')->assertForbidden();
        $this->actingAs($staff)->getJson('/api/admin/backups/')->assertForbidden();
        $this->actingAs($staff)->get('/api/admin/backups/download/')->assertForbidden();
    }

    public function test_link_telegram_and_get_booking_alerts(): void
    {
        Http::fake(['api.telegram.org/*/getMe' => Http::response(['ok' => true, 'result' => ['username' => 'WahdanBot']])]);
        $admin = $this->user('admin');

        $this->actingAs($admin)->putJson('/api/admin/notifications/telegram-token/', ['token' => 'nope'])
            ->assertStatus(400);
        $this->actingAs($admin)->putJson('/api/admin/notifications/telegram-token/', ['token' => self::TOKEN])
            ->assertOk()->assertJsonPath('telegram.bot', 'WahdanBot')->assertJsonPath('telegram.has_token', true);
        $this->assertArrayNotHasKey('token', $this->actingAs($admin)->getJson('/api/admin/notifications/')->json('telegram'));

        $url = $this->actingAs($admin)->postJson('/api/admin/notifications/telegram-link/')->assertOk()->json('url');
        $this->assertStringStartsWith('https://t.me/WahdanBot?start=', $url);
        $code = substr($url, strlen('https://t.me/WahdanBot?start='));
        $this->fakeTelegram([
            ['update_id' => 1, 'message' => ['text' => '/start wrongcode', 'chat' => ['id' => 111, 'first_name' => 'غريب']]],
            ['update_id' => 2, 'message' => ['text' => '/start '.$code, 'chat' => ['id' => 777, 'first_name' => 'وهدان']]],
        ]);

        // لسه محدش داس Start
        $this->actingAs($admin)->postJson('/api/admin/notifications/telegram-link/check/')
            ->assertOk()->assertJsonPath('linked', false);

        $this->actingAs($admin)->postJson('/api/admin/notifications/telegram-link/check/')
            ->assertOk()->assertJsonPath('linked', true)
            ->assertJsonPath('telegram.chats.0.id', '777')
            ->assertJsonPath('telegram.chats.0.name', 'وهدان');

        // الحجز الجديد بيوصل لتيليجرام
        $service = Service::create([
            'name_ar' => 'تغيير زيت', 'name_en' => 'Oil change', 'description_ar' => '', 'description_en' => '',
            'duration_minutes' => 30, 'price' => 350, 'is_active' => true,
        ]);
        $booking = Booking::create([
            'service_id' => $service->id, 'customer_name' => 'أحمد', 'phone' => '01012345678',
            'car_type' => 'Hyundai', 'car_model' => 'Elantra',
            'preferred_date' => now()->addDay()->toDateString(), 'preferred_time' => '10:00', 'status' => 'pending',
        ]);
        $this->assertNotNull($booking->id);
        $this->actingAs($admin)->postJson('/api/admin/notifications/test/')->assertOk()->assertJsonPath('sent', true);
        Http::assertSent(fn (HttpRequest $r) => str_ends_with($r->url(), '/sendMessage') && $r['chat_id'] === '777'
            && str_contains($r['text'], 'تجربة'));

        $this->actingAs($admin)->deleteJson('/api/admin/notifications/telegram-chats/777/')
            ->assertOk()->assertJsonCount(0, 'telegram.chats');

        // مسح التوكن بيفك كل حاجة
        $this->actingAs($admin)->putJson('/api/admin/notifications/telegram-token/', ['token' => ''])
            ->assertOk()->assertJsonPath('telegram.has_token', false);
        $this->assertSame([], AppSettings::all());
    }

    public function test_backups_are_created_listed_pruned_and_downloadable(): void
    {
        $admin = $this->user('admin');
        $this->actingAs($admin)->getJson('/api/admin/backups/')->assertOk()->assertJsonCount(0, 'backups');

        $backup = app(Backup::class);
        $backup->ensureDaily();
        $backup->ensureDaily(); // نسخة واحدة بس في اليوم
        $this->assertCount(1, $backup->list());

        $res = $this->actingAs($admin)->get('/api/admin/backups/download/')->assertOk();
        $this->assertStringContainsString('wahdan-backup-', $res->headers->get('content-disposition'));
        $file = $res->baseResponse->getFile()->getPathname();
        $this->assertSame('SQLite format 3', substr((string) file_get_contents($file), 0, 15));
        unlink($file);

        // بيحتفظ بآخر 14 بس
        $dir = config('services.backups.dir');
        foreach (range(1, 20) as $i) {
            $f = $dir."/wahdan-2020-01-{$i}_000000.sqlite";
            file_put_contents($f, 'x');
            touch($f, time() - 86400 * (30 + $i));
        }
        $this->actingAs($admin)->postJson('/api/admin/backups/')->assertOk()->assertJsonCount(Backup::KEEP, 'backups');
    }
}
