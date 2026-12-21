<?php

namespace App\Observers;

use App\Models\Customer;
use App\Models\GalleryItem;
use App\Models\Location;
use App\Models\Offer;
use App\Models\Part;
use App\Models\Service;
use App\Models\SiteContent;
use App\Models\Vehicle;
use App\Models\WorkshopSettings;
use App\Services\AuditLogger;
use Illuminate\Database\Eloquent\Model;

/**
 * بيسجّل في سجل المراجعة أي إضافة أو تعديل في البيانات الأساسية (العملاء، العربيات، القطع،
 * الخدمات والأسعار، ومحتوى الموقع والإعدادات) من غير ما كل شاشة تفتكر تسجّل لوحدها.
 * بيكتب الحقول اللي اتغيرت بس، قبل وبعد.
 */
class AuditTrail
{
    /** الحقول اللي مالهاش لازمة في السجل أو بتتسجّل في مكان تاني. */
    private const ALWAYS_IGNORED = ['id', 'created_at', 'updated_at', 'password', 'remember_token'];

    public function __construct(private AuditLogger $audit) {}

    /**
     * لكل موديل: نوع العملية، اسم القسم (للموقع)، الاسم اللي يتعرض، الحقول المتجاهلة،
     * وهل نسجّل الحذف هنا (لو الشاشة نفسها مش بتسجّله).
     */
    private static function spec(Model $m): ?array
    {
        return match (true) {
            $m instanceof Customer => ['customer_save', '', fn ($c) => $c->name, ['is_favorite'], false],
            $m instanceof Vehicle => ['vehicle_save', '',
                fn ($v) => trim(implode(' ', array_filter([$v->make, $v->model, $v->plate_number]))), [], false],
            // المخزن بيتسجّل كـ«تغيير في المخزن» مع سببه، فهنا السعر والبيانات بس
            $m instanceof Part => ['part_save', '', fn ($p) => $p->name_ar, ['stock_qty'], false],
            $m instanceof Service => ['service_save', '', fn ($s) => $s->name_ar, ['sort_order'], true],
            $m instanceof Offer => ['site_update', 'العروض', fn ($o) => $o->title_ar, ['sort_order'], true],
            $m instanceof GalleryItem => ['site_update', 'المعرض', fn ($g) => $g->title_ar ?: 'صورة', ['sort_order'], true],
            $m instanceof Location => ['site_update', 'العنوان والتواصل', fn ($l) => $l->name_ar, ['sort_order'], true],
            $m instanceof SiteContent => ['site_update', 'نصوص الصفحة', fn () => 'الصفحة الرئيسية', [], false],
            // تشغيل الإضافات بيتسجّل لوحده
            $m instanceof WorkshopSettings => ['settings_update', '', fn () => 'إعدادات الورشة',
                array_merge(['singleton_key'], array_filter(array_keys($m->getAttributes()), fn ($k) => str_starts_with($k, 'addon_'))), false],
            default => null,
        };
    }

    public function created(Model $m): void
    {
        if ($m instanceof WorkshopSettings || $m instanceof SiteContent) {
            return; // بيتعملوا مرة واحدة أوتوماتيك، مش تعديل من حد
        }
        $this->write($m, null, $this->values($m, array_keys($m->getAttributes()), skipEmpty: true));
    }

    public function updated(Model $m): void
    {
        $keys = array_keys($m->getChanges());
        $after = $this->values($m, $keys);
        if (! $after) {
            return;
        }
        $before = [];
        foreach (array_keys($after) as $k) {
            $before[$k] = $this->short($m->getOriginal($k));
        }
        $this->write($m, $before, $after);
    }

    public function deleted(Model $m): void
    {
        $spec = self::spec($m);
        if (! $spec || ! $spec[4] || $this->fromCommandLine()) {
            return;
        }
        $this->audit->log($this->request(), 'delete', $m, $this->label($m, $spec), null, null);
    }

    private function write(Model $m, ?array $before, array $after): void
    {
        $spec = self::spec($m);
        if (! $spec || $this->fromCommandLine()) {
            return;
        }
        $this->audit->log($this->request(), $spec[0], $m, $this->label($m, $spec), $before, $after);
    }

    private function label(Model $m, array $spec): string
    {
        $name = (string) ($spec[2])($m);

        return $spec[1] !== '' ? "{$spec[1]}: {$name}" : $name;
    }

    /** الحقول اللي تستاهل تتسجّل، بقيم مختصرة. */
    private function values(Model $m, array $keys, bool $skipEmpty = false): array
    {
        $ignored = array_merge(self::ALWAYS_IGNORED, self::spec($m)[3] ?? [], $m->getHidden());
        $out = [];
        foreach ($keys as $k) {
            if (in_array($k, $ignored, true) || str_ends_with($k, '_token')) {
                continue;
            }
            $v = $m->getAttribute($k);
            if ($skipEmpty && ($v === null || $v === '')) {
                continue; // في الإضافة مالوش لازمة نكتب الحقول الفاضية
            }
            $out[$k] = $this->short($v);
        }

        return $out;
    }

    /** القيم الطويلة (زي قوائم المحتوى) بتتسجّل إنها اتغيرت من غير ما تملا السجل. */
    private function short(mixed $v): mixed
    {
        if ($v instanceof \DateTimeInterface) {
            return $v->format('Y-m-d');
        }
        if (is_array($v) || is_object($v)) {
            $json = json_encode($v, JSON_UNESCAPED_UNICODE);

            return mb_strlen((string) $json) > 200 ? '(قائمة اتعدّلت)' : $json;
        }
        if (is_string($v) && mb_strlen($v) > 200) {
            return mb_substr($v, 0, 200).'…';
        }

        return $v;
    }

    /** أوامر التجهيز من سطر الأوامر (migrate/seed) مش شغل حد، فمالهاش مكان في السجل. */
    private function fromCommandLine(): bool
    {
        return app()->runningInConsole() && ! app()->runningUnitTests();
    }

    private function request(): ?\Illuminate\Http\Request
    {
        return app()->bound('request') ? request() : null;
    }

    /** الموديلات اللي بتتراقب. */
    public static function models(): array
    {
        return [Customer::class, Vehicle::class, Part::class, Service::class, Offer::class,
            GalleryItem::class, Location::class, SiteContent::class, WorkshopSettings::class];
    }
}
