<?php

namespace App\Support;

use App\Models\User;

/**
 * صلاحيات لوحة التحكم. المدير (role=admin) بيعمل كل حاجة، والموظف (role=staff) ليه أقسام محددة.
 * أي مسار في /api/admin/ مش موجود في RULES بيبقى للمدير بس، فمسار جديد مبيتفتحش لحد بالغلط.
 */
class Permissions
{
    public const LIST = [
        ['key' => 'bookings', 'ar' => 'الحجوزات', 'en' => 'Bookings', 'group' => 'work'],
        ['key' => 'workOrders', 'ar' => 'أوامر الشغل', 'en' => 'Work orders', 'group' => 'work'],
        ['key' => 'inspections', 'ar' => 'الفحص', 'en' => 'Inspections', 'group' => 'work'],
        ['key' => 'technicians', 'ar' => 'الفنيين والمهام', 'en' => 'Technicians and tasks', 'group' => 'work'],
        ['key' => 'quotations', 'ar' => 'المقايسات', 'en' => 'Quotations', 'group' => 'work'],
        ['key' => 'warranty', 'ar' => 'الضمان', 'en' => 'Warranty', 'group' => 'work'],
        ['key' => 'reminders', 'ar' => 'تنبيهات الصيانة', 'en' => 'Service reminders', 'group' => 'work'],
        ['key' => 'customers', 'ar' => 'العملاء والعربيات', 'en' => 'Customers and cars', 'group' => 'work'],
        ['key' => 'parts', 'ar' => 'مخزن قطع الغيار', 'en' => 'Parts stock', 'group' => 'money'],
        ['key' => 'invoices', 'ar' => 'الفواتير', 'en' => 'Invoices', 'group' => 'money'],
        ['key' => 'accounting', 'ar' => 'الحسابات والمشتريات', 'en' => 'Accounts and purchases', 'group' => 'money'],
        ['key' => 'reports', 'ar' => 'الملخص والإحصائيات والحملات', 'en' => 'Summary, statistics and campaigns', 'group' => 'money'],
        ['key' => 'website', 'ar' => 'الموقع: الصور والنصوص والخدمات والعروض والمواعيد', 'en' => 'Website: photos, text, services, offers and hours', 'group' => 'site'],
        ['key' => 'audit', 'ar' => 'سجل المراجعة', 'en' => 'Audit log', 'group' => 'site'],
    ];

    /** اللي الموظف كان بيشوفه قبل ما الصلاحيات تتضاف: لأي حساب قديم صلاحياته مش متحددة. */
    public const STAFF_DEFAULT = ['bookings', 'workOrders', 'inspections', 'technicians', 'quotations', 'warranty',
        'reminders', 'customers', 'parts', 'invoices'];

    /** أي موظف داخل (من غير صلاحية معينة) */
    private const ANY = ['*'];

    /** المدير بس */
    private const ADMIN = [];

    /**
     * [المسار بعد admin/ ، صلاحيات التعديل، صلاحيات زيادة للقراءة بس]. أول سطر ينطبق هو اللي بيتاخد بيه.
     * القراءة الزيادة عشان الشاشات اللي بتختار من قايمة تانية (أمر الشغل بيختار عميل وقطعة مثلًا).
     */
    private const RULES = [
        ['#^(overview|addons)/$#', self::ADMIN, self::ANY],
        ['#^bookings/#', ['bookings'], []],
        ['#^(customers|vehicles)/(\d+/)?$#', ['customers'], ['workOrders', 'inspections', 'quotations', 'invoices']],
        ['#^(customers|vehicles)/#', ['customers'], []],
        ['#^reminders/#', ['reminders'], []],
        ['#^send-whatsapp/#', ['reminders', 'customers', 'bookings', 'quotations', 'invoices', 'inspections'], []],
        ['#^parts/$#', ['parts'], ['workOrders', 'quotations', 'accounting', 'invoices']],
        ['#^parts/#', ['parts'], []],
        ['#^work-orders/\d+/profit/#', ['accounting'], []],
        ['#^work-orders/\d+/(warranty|link-origin|warranty-claims)/#', ['workOrders', 'warranty'], []],
        ['#^work-orders/\d+/(tasks|quality)/#', ['workOrders', 'technicians'], []],
        ['#^work-orders/$#', ['workOrders'], ['inspections', 'accounting']],
        ['#^work-orders/#', ['workOrders'], []],
        ['#^technicians/$#', ['technicians'], ['workOrders']],
        ['#^technicians/#', ['technicians'], []],
        ['#^tasks/#', ['technicians', 'workOrders'], []],
        ['#^invoices/#', ['invoices'], []],
        ['#^quotations/#', ['quotations'], []],
        ['#^inspection(s|-templates)/#', ['inspections'], []],
        ['#^warranties/#', ['warranty'], []],
        ['#^warranty-claims/#', ['warranty', 'workOrders'], []],
        ['#^(expense-categories|expenses|suppliers|purchases|accounting)/#', ['accounting'], []],
        ['#^workshop/(summary|stats)/#', ['reports'], []],
        ['#^campaigns/#', ['reports'], []],
        ['#^audit-log/#', ['audit'], []],
        ['#^(services|gallery|offers|locations|site-content|site-images)/#', ['website'], []],
        ['#^workshop/settings/#', ['website'], []],
    ];

    /** الحذف النهائي للحجوزات وأوامر الشغل للمدير بس، حتى لو الموظف معاه القسم */
    private const ADMIN_DELETE = '#^(bookings|work-orders)/\d+/$#';

    /** @return string[] */
    public static function keys(): array
    {
        return array_column(self::LIST, 'key');
    }

    /** @return string[] صلاحيات المستخدم الفعلية */
    public static function of(?User $user): array
    {
        return match (true) {
            $user === null => [],
            $user->role === 'admin' => self::keys(),
            $user->role === 'staff' => array_values(array_intersect(self::keys(), $user->permissions ?? self::STAFF_DEFAULT)),
            default => [],
        };
    }

    public static function has(?User $user, string $key): bool
    {
        return in_array($key, self::of($user), true);
    }

    /** $path: مسار الطلب كامل زي api/admin/bookings/5 */
    public static function allows(User $user, string $method, string $path): bool
    {
        if ($user->role === 'admin') {
            return true;
        }
        $rest = rtrim(substr(ltrim($path, '/'), strlen('api/admin/')), '/').'/';
        $method = strtoupper($method);
        if ($method === 'DELETE' && preg_match(self::ADMIN_DELETE, $rest)) {
            return false;
        }
        foreach (self::RULES as [$pattern, $write, $extraRead]) {
            if (preg_match($pattern, $rest)) {
                $needed = in_array($method, ['GET', 'HEAD'], true) ? [...$write, ...$extraRead] : $write;

                return $needed === self::ANY || array_intersect($needed, self::of($user)) !== [];
            }
        }

        return false;
    }
}
