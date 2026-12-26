<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Str;
use Tests\TestCase;

class UsersAndSessionsTest extends TestCase
{
    use RefreshDatabase;

    private const PASS = 'Kj7!vextorQ';

    private function user(string $username, string $role = 'admin', array $extra = []): User
    {
        $u = new User(['name' => $username, 'username' => $username, 'email' => "{$username}@example.com",
            'role' => $role, 'password' => self::PASS]);
        $u->forceFill($extra)->save();

        return $u->fresh();
    }

    /** طلب من جهاز معيّن: كل جهاز ليه كوكي جلسة لوحده، والجلسات في ملفات زي الاستضافة. */
    private function device(?string &$cookie, string $method, string $url, array $data = [])
    {
        Auth::forgetGuards();
        $this->app->forgetInstance('session');
        $this->app->forgetInstance('session.store');
        $this->app->forgetInstance(\Illuminate\Session\Middleware\StartSession::class);
        $this->defaultCookies = $this->unencryptedCookies = [];
        $name = config('session.cookie');
        if ($cookie !== null) {
            $this->withUnencryptedCookie($name, $cookie);
        }
        $res = $this->withCredentials()->json($method, $url, $data);
        $cookie = $res->getCookie($name, false)?->getValue() ?? $cookie;

        return $res;
    }

    public function test_changing_password_signs_out_other_devices_only(): void
    {
        $dir = $this->scratchDir.'/sessions';
        mkdir($dir, 0755, true);
        config(['session.driver' => 'file', 'session.files' => $dir]);
        $owner = $this->user('wahdan', 'admin', ['is_owner' => true]);
        $login = fn (?string &$c, string $p) => $this->device($c, 'POST', '/api/auth/login/', ['username' => 'wahdan', 'password' => $p]);
        $me = fn (?string &$c) => $this->device($c, 'GET', '/api/auth/me/');

        $phone = $laptop = null;
        $login($phone, self::PASS)->assertOk();
        $login($laptop, self::PASS)->assertOk();
        $me($phone)->assertOk();
        $me($laptop)->assertOk();

        $this->device($laptop, 'POST', '/api/auth/account/', ['current_password' => self::PASS,
            'password' => 'Zq9#murkelB', 'confirm_password' => 'Zq9#murkelB'])->assertOk();

        $me($laptop)->assertOk();
        // الموقع العام بيفضل شغال على الجهاز اللي خرج، واللوحة لأ
        $this->device($phone, 'GET', '/api/services/')->assertOk();
        $me($phone)->assertStatus(401);
        $this->device($phone, 'GET', '/api/admin/bookings/')->assertStatus(403);
        $login($phone, self::PASS)->assertStatus(400);
        $login($phone, 'Zq9#murkelB')->assertOk();

        // إيقاف الحساب بيخرّجه برضه
        $owner->forceFill(['is_active' => false])->save();
        $me($laptop)->assertStatus(401);
        $login($laptop, 'Zq9#murkelB')->assertStatus(400);
    }

    public function test_admin_manages_users_but_owner_and_self_are_protected(): void
    {
        $owner = $this->user('wahdan', 'admin', ['is_owner' => true]);
        $body = ['name' => 'سامي', 'username' => 'sami', 'email' => 'sami@example.com', 'password' => 'Zq9#murkelB',
            'role' => 'staff', 'permissions' => ['parts', 'website']];

        $id = $this->actingAs($owner)->postJson('/api/admin/users/', $body)->assertCreated()
            ->assertJsonPath('permissions', ['parts', 'website'])->json('id');
        $this->postJson('/api/admin/users/', $body)->assertStatus(400)
            ->assertJsonPath('errors.username.0.code', 'username_taken')->assertJsonPath('errors.email.0.code', 'email_taken');
        $this->postJson('/api/admin/users/', [...$body, 'username' => 'x', 'email' => 'x@example.com', 'password' => '123', 'permissions' => ['root']])
            ->assertStatus(400)->assertJsonStructure(['errors' => ['password', 'permissions']]);
        $this->assertDatabaseCount('users', 2);
        $this->assertStringNotContainsString('murkel', (string) json_encode(\App\Models\AuditLog::all()));

        // الموظف: أقسامه بس، ومفيش وصول للمستخدمين ولا يقدر يدي نفسه صلاحيات
        $sami = User::find($id);
        $this->actingAs($sami);
        $this->getJson('/api/admin/parts/')->assertOk();
        $this->getJson('/api/admin/site-content/')->assertOk();
        $this->getJson('/api/admin/bookings/')->assertStatus(403);
        $this->getJson('/api/admin/customers/')->assertStatus(403);
        $this->getJson('/api/admin/backups/')->assertStatus(403);
        $this->getJson('/api/admin/users/')->assertStatus(403);
        $this->patchJson("/api/admin/users/{$id}/", ['role' => 'admin'])->assertStatus(403);
        $this->postJson('/api/auth/account/', ['current_password' => 'Zq9#murkelB', 'username' => 'sami2', 'role' => 'admin', 'permissions' => ['audit']])->assertOk();
        $this->assertSame(['staff', ['parts', 'website']], [$sami->fresh()->role, $sami->fresh()->permissions]);

        // مدير تاني يقدر يضيف، بس مينفعش يلمس صاحب الموقع ولا نفسه
        $this->actingAs($owner)->patchJson("/api/admin/users/{$id}/", ['role' => 'admin'])->assertOk()->assertJsonPath('role', 'admin');
        $this->actingAs($sami->fresh());
        $this->patchJson("/api/admin/users/{$owner->id}/", ['password' => 'Zq9#murkelC'])->assertStatus(403);
        $this->deleteJson("/api/admin/users/{$owner->id}/")->assertStatus(403);
        $this->deleteJson("/api/admin/users/{$id}/")->assertStatus(403);

        $this->actingAs($owner)->deleteJson("/api/admin/users/{$id}/")->assertOk();
        $this->assertNull(User::find($id));
        $this->assertDatabaseHas('audit_logs', ['action' => 'user_delete']);
    }

    /** أي مسار للوحة لازم يعدّي على الصلاحيات، والموظف من غير صلاحيات ميوصلش لغير الأساسي. */
    public function test_every_admin_route_is_behind_permissions(): void
    {
        $nobody = $this->user('nobody', 'staff', ['permissions' => []]);
        $open = [];
        foreach (Route::getRoutes() as $route) {
            if (! str_starts_with($route->uri(), 'api/admin/')) {
                continue;
            }
            $this->assertContains('permission', $route->gatherMiddleware(), $route->uri());
            foreach (array_diff($route->methods(), ['HEAD']) as $method) {
                $path = preg_replace('/\{\w+\}/', '1', $route->uri());
                if (\App\Support\Permissions::allows($nobody, $method, $path)) {
                    $open[] = $method.' '.$path;
                }
            }
        }
        sort($open);
        $this->assertSame(['GET api/admin/addons', 'GET api/admin/overview'], array_map(fn ($p) => Str::replaceEnd('/', '', $p), $open));
    }

    public function test_migration_marks_first_admin_as_owner(): void
    {
        $migration = require database_path('migrations/2026_12_26_000001_add_permissions_to_users_table.php');
        $this->user('clerk', 'staff');
        $first = $this->user('first');
        $this->user('second');
        $migration->down();
        $migration->up();
        $this->assertSame([$first->id], User::where('is_owner', true)->pluck('id')->all());
    }

    public function test_login_by_email_and_keep_me_signed_in(): void
    {
        $user = $this->user('wahdan');
        $cookie = fn ($res) => $res->getCookie(config('session.cookie'), false);
        $login = fn (array $d) => $this->postJson('/api/auth/login/', $d + ['password' => self::PASS]);

        $this->assertNotSame(0, $cookie($login(['username' => ' WAHDAN@example.com '])->assertOk())->getExpiresTime());
        config(['session.expire_on_close' => false]);
        $this->assertSame(0, $cookie($login(['username' => 'Wahdan', 'remember' => false])->assertOk())->getExpiresTime());

        // من غير «خليني مسجّل دخول»: 12 ساعة من غير استخدام = خروج
        $this->getJson('/api/auth/me/')->assertOk();
        $this->travel(13)->hours();
        $this->withSession(['last_seen' => time() - 13 * 3600])->getJson('/api/auth/me/')->assertStatus(401);

        $login(['username' => 'nobody'])->assertStatus(400)->assertJsonPath('code', 'bad_credentials');
        $user->forceFill(['is_active' => false])->save();
        $login(['username' => 'wahdan'])->assertStatus(400)->assertJsonPath('code', 'disabled');
    }

    public function test_code_requests_are_limited_and_never_reveal_accounts(): void
    {
        $this->user('wahdan');
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        $ask = fn (string $login) => $this->postJson('/api/auth/forgot-password/', ['login' => $login]);

        $this->assertSame($ask('wahdan')->assertOk()->json(), $ask('nobody')->assertOk()->json());
        for ($i = 0; $i < 4; $i++) {
            $ask('wahdan')->assertOk();
            $ask('nobody')->assertOk();
        }
        $this->assertSame($ask('wahdan@example.com')->assertStatus(429)->json(), $ask('nobody')->assertStatus(429)->json());
    }

    public function test_account_changes_send_security_emails(): void
    {
        $user = $this->user('wahdan');
        config(['mail.default' => 'array']);
        $sent = fn () => app('mail.manager')->mailer('array')->getSymfonyTransport()->messages()
            ->map(fn ($m) => $m->getEnvelope()->getRecipients()[0]->getAddress())
            ->unique()->values()->all(); // الاختبار بيشغّل terminate كذا مرة في نفس التطبيق

        $this->actingAs($user)->postJson('/api/auth/account/', ['current_password' => self::PASS, 'email' => 'new@example.com'])->assertOk();
        $this->assertSame(['wahdan@example.com'], $sent());

        $this->actingAs($user)->postJson('/api/auth/account/', ['current_password' => self::PASS,
            'password' => 'Zq9#murkelB', 'confirm_password' => 'Zq9#murkelB'])->assertOk()->assertJsonPath('recovery_code', null);
        $this->assertSame(['wahdan@example.com', 'new@example.com'], $sent());
    }
}
