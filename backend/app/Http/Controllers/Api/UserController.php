<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use App\Support\AccountRules;
use App\Support\PasswordRules;
use App\Support\Permissions;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * مستخدمين لوحة التحكم (للمدير بس): إضافة، تعديل الصلاحيات، إيقاف، حذف.
 * صاحب الموقع (is_owner) محدش غيره يقدر يعدّله، ومحدش يقدر يوقفه أو يحذفه.
 */
class UserController extends Controller
{
    public function __construct(private AuditLogger $audit) {}

    private function serialize(User $user, Request $request): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'role' => $user->role,
            'permissions' => Permissions::of($user),
            'is_active' => ! $user->isDisabled(),
            'is_owner' => (bool) $user->is_owner,
            'is_me' => $user->id === $request->user()->id,
        ];
    }

    public function index(Request $request): JsonResponse
    {
        return response()->json([
            'users' => User::whereIn('role', ['admin', 'staff'])->orderByDesc('is_owner')->orderBy('role')->orderBy('id')->get()
                ->map(fn (User $u) => $this->serialize($u, $request))->values(),
            'permissions' => Permissions::LIST,
            'password_min_length' => PasswordRules::MIN_LENGTH,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        return $this->save($request, new User);
    }

    public function update(Request $request, User $user): JsonResponse
    {
        return $this->locked($request, $user) ?? $this->save($request, $user);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($locked = $this->locked($request, $user)) {
            return $locked;
        }
        $this->audit->log($request, 'user_delete', $user, $user->username, $this->auditData($user));
        $user->delete();

        return response()->json(['ok' => true]);
    }

    /** حسابك انت بيتعدّل من «حسابي» (وبكلمة المرور الحالية)، وحساب صاحب الموقع مقفول على غيره. */
    private function locked(Request $request, User $user): ?JsonResponse
    {
        $detail = match (true) {
            (bool) $user->is_owner => UiLang::tr($request, 'حساب صاحب الموقع مينفعش يتعدّل أو يتحذف من هنا.', 'The site owner account cannot be edited or deleted here.'),
            $user->id === $request->user()->id => UiLang::tr($request, 'حسابك انت بتعدّله من صفحة «حسابي».', 'Edit your own account from the “My account” page.'),
            default => null,
        };

        return $detail === null ? null : response()->json(['detail' => $detail], 403);
    }

    private function auditData(User $user): array
    {
        return ['name' => $user->name, 'username' => $user->username, 'email' => $user->email, 'role' => $user->role,
            'permissions' => implode('، ', Permissions::of($user)), 'is_active' => ! $user->isDisabled()];
    }

    private function save(Request $request, User $user): JsonResponse
    {
        $isNew = ! $user->exists;
        $before = $isNew ? null : $this->auditData($user);
        $text = fn (string $key, ?string $current) => $request->exists($key)
            ? trim(is_scalar($request->input($key)) ? (string) $request->input($key) : '')
            : (string) $current;

        $username = $text('username', $user->username);
        $email = strtolower($text('email', $user->email));
        $name = $text('name', $user->name);
        $role = $text('role', $user->role ?? 'staff');
        $password = is_string($request->input('password')) ? $request->input('password') : '';
        $permissions = $request->input('permissions', $isNew ? [] : Permissions::of($user));

        $errors = array_filter([
            'username' => AccountRules::usernameErrors($username, $user->id),
            'email' => AccountRules::emailErrors($email, $user->id),
        ]);
        $fail = fn (string $ar, string $en) => [PasswordRules::err('invalid', UiLang::tr($request, $ar, $en))];
        if (mb_strlen($name) > 150) {
            $errors['name'] = $fail('الاسم طويل جدًا', 'The name is too long');
        }
        if (! in_array($role, ['admin', 'staff'], true)) {
            $errors['role'] = $fail('نوع الحساب مش صحيح', 'Invalid account type');
        }
        if ($role === 'staff') {
            if (! is_array($permissions) || array_filter($permissions, fn ($p) => ! in_array($p, Permissions::keys(), true))) {
                $errors['permissions'] = $fail('فيه صلاحية مش معروفة', 'Unknown permission');
            } elseif ($permissions === []) {
                $errors['permissions'] = $fail('اختار صلاحية واحدة على الأقل', 'Choose at least one permission');
            }
        }

        $user->fill(['username' => $username, 'email' => $email, 'name' => $name !== '' ? $name : $username, 'role' => $role]);
        if ($isNew || $password !== '') {
            if ($found = PasswordRules::errorsFor($user, $password, '', UiLang::lang($request))) {
                $errors['password'] = $found;
            }
        }
        if ($errors) {
            return response()->json(['errors' => $errors], 400);
        }

        if ($role === 'staff') {
            $user->permissions = array_values(array_intersect(Permissions::keys(), $permissions));
        }
        if ($request->exists('is_active')) {
            $user->is_active = $request->boolean('is_active');
        }
        if ($password !== '') {
            $user->password = $password; // بيخرّج المستخدم ده من كل أجهزته (KeepSessionValid)
            $user->remember_token = Str::random(60);
        }
        $user->save();
        $user->refresh();

        $this->audit->log($request, $isNew ? 'user_create' : 'user_update', $user, $user->username, $before,
            $this->auditData($user) + ($password !== '' && ! $isNew ? ['password_changed' => true] : []));

        return response()->json($this->serialize($user, $request), $isNew ? 201 : 200);
    }
}
