<?php

namespace App\Support;

use App\Models\WorkshopSettings;

class AddonsCatalog
{
    public const LIST = [
        ['key' => 'campaigns', 'field' => 'addon_campaigns', 'ar' => 'الحملات', 'en' => 'Campaigns',
            'ar_desc' => 'شاشة بتوريك كل حملة إعلانية جابت كام حجز، وكام منهم بقى أمر شغل، وكام جنيه اتفوتر منها.',
            'en_desc' => 'Shows how many bookings, work orders and invoiced pounds each ad campaign brought in.', 'gate' => 'all'],
        ['key' => 'quotations', 'field' => 'addon_quotations', 'ar' => 'المقايسات', 'en' => 'Quotations',
            'ar_desc' => 'عرض سعر للعميل قبل الشغل بنسخ وموافقة بند بند، ولينك يبعته للعميل.',
            'en_desc' => 'Priced quotes for the customer before work, with versions, per-line approval and a share link.', 'gate' => 'write'],
        ['key' => 'inspections', 'field' => 'addon_inspections', 'ar' => 'الفحص والتشخيص', 'en' => 'Inspection',
            'ar_desc' => 'قوائم فحص وصور ولينك تقرير للعميل.',
            'en_desc' => 'Checklists, photos and a shareable report link.', 'gate' => 'write'],
        ['key' => 'technicians', 'field' => 'addon_technicians', 'ar' => 'الفنيين والمهام', 'en' => 'Technicians and tasks',
            'ar_desc' => 'فنيين ومهام على أمر الشغل ومراجعة جودة قبل التسليم، ولازم المهام تتقفل قبل التسليم.',
            'en_desc' => 'Technicians, tasks per work order and a quality review before delivery. Open tasks block delivery.', 'gate' => 'write'],
        ['key' => 'accounting', 'field' => 'addon_accounting', 'ar' => 'الحسابات والمشتريات', 'en' => 'Accounts and purchases',
            'ar_desc' => 'مصروفات وموردين وفواتير شراء وربح كل أمر شغل.',
            'en_desc' => 'Expenses, suppliers, purchase invoices and profit per work order.', 'gate' => 'write'],
        ['key' => 'warranty', 'field' => 'addon_warranty', 'ar' => 'الضمان وما بعد البيع', 'en' => 'Warranty',
            'ar_desc' => 'مدة ضمان على الشغل والقطع، وربط الشكاوى بأمر سابق، وقرار قبول أو رفض المطالبة.',
            'en_desc' => 'Warranty periods on labour and parts, linking complaints to earlier jobs, and accept or reject decisions.', 'gate' => 'write'],
        ['key' => 'stats', 'field' => 'addon_stats', 'ar' => 'الإحصائيات', 'en' => 'Statistics',
            'ar_desc' => 'شاشة أرقام المركز: الإيراد، أكتر خدمة وقطعة، والعملاء اللي بيرجعوا.',
            'en_desc' => 'The workshop numbers screen: revenue, top services and parts, returning customers.', 'gate' => 'write'],
        ['key' => 'audit', 'field' => 'addon_audit', 'ar' => 'سجل المراجعة', 'en' => 'Audit log',
            'ar_desc' => 'شاشة بتعرض مين عمل إيه ومتى. التسجيل شغال دايمًا حتى لو الشاشة مقفولة.',
            'en_desc' => 'A screen showing who did what and when. Recording always continues even while the screen is hidden.', 'gate' => 'write'],
    ];

    public static function enabled(string $key): bool
    {
        foreach (self::LIST as $spec) {
            if ($spec['key'] === $key) {
                return (bool) WorkshopSettings::getSolo()->{$spec['field']};
            }
        }

        return false;
    }

    public static function flags(): array
    {
        $settings = WorkshopSettings::getSolo();
        $out = [];
        foreach (self::LIST as $spec) {
            $out[$spec['key']] = (bool) $settings->{$spec['field']};
        }

        return $out;
    }

    public static function labels(): array
    {
        $out = [];
        foreach (self::LIST as $spec) {
            $out[$spec['key']] = $spec['ar'];
        }

        return $out;
    }

    public static function catalog(): array
    {
        $flags = self::flags();

        return array_map(fn ($spec) => [
            'key' => $spec['key'],
            'ar' => $spec['ar'],
            'en' => $spec['en'],
            'ar_desc' => $spec['ar_desc'],
            'en_desc' => $spec['en_desc'],
            'gate' => $spec['gate'],
            'on' => $flags[$spec['key']],
        ], self::LIST);
    }

    /** مسارات الـ API الخاصة بكل إضافة (بعد /api/admin/). */
    public const ROUTES = [
        'campaigns' => ['#^campaigns/#'],
        'quotations' => ['#^quotations/#'],
        'inspections' => ['#^inspection(s|-templates)/#'],
        'technicians' => ['#^(technicians|tasks)/#', '#^work-orders/\d+/(tasks|quality)/#'],
        'accounting' => ['#^(expense-categories|expenses|suppliers|purchases|accounting)/#', '#^work-orders/\d+/profit/#'],
        'warranty' => ['#^(warranties|warranty-claims)/#', '#^work-orders/\d+/(warranty|link-origin|warranty-claims)/#'],
    ];

    /** مفتاح الإضافة اللي المسار ده بتاعها، أو null. */
    public static function addonForPath(string $path): ?string
    {
        $path = ltrim($path, '/');
        if (! str_starts_with($path, 'api/admin/')) {
            return null;
        }
        $rest = rtrim(substr($path, strlen('api/admin/')), '/').'/';
        foreach (self::ROUTES as $key => $patterns) {
            foreach ($patterns as $rx) {
                if (preg_match($rx, $rest)) {
                    return $key;
                }
            }
        }

        return null;
    }

    public static function spec(string $key): ?array
    {
        foreach (self::LIST as $spec) {
            if ($spec['key'] === $key) {
                return $spec;
            }
        }

        return null;
    }
}
