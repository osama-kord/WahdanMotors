<?php

namespace App\Support;

/**
 * إعدادات صغيرة بتتغيّر من لوحة التحكم ومحتاجين نحفظها من غير migration
 * (الاستضافة مفيهاش artisan). بتتخزن JSON في storage برّه فولدر الويب.
 */
class AppSettings
{
    public static function path(): string
    {
        return (string) config('services.app_settings_path', storage_path('app/private/app-settings.json'));
    }

    public static function all(): array
    {
        $file = self::path();
        if (! is_file($file)) {
            return [];
        }
        $data = json_decode((string) file_get_contents($file), true);

        return is_array($data) ? $data : [];
    }

    public static function get(string $key, mixed $default = null): mixed
    {
        return self::all()[$key] ?? $default;
    }

    /** بيدمج القيم الجديدة مع القديمة؛ null بيمسح المفتاح. */
    public static function put(array $values): void
    {
        $data = self::all();
        foreach ($values as $k => $v) {
            if ($v === null) {
                unset($data[$k]);
            } else {
                $data[$k] = $v;
            }
        }
        $file = self::path();
        if (! is_dir(dirname($file))) {
            mkdir(dirname($file), 0755, true);
        }
        file_put_contents($file, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    }
}
