<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * نسخ احتياطية لقاعدة البيانات (SQLite). الاستضافة مفيهاش cron مضمون،
 * فالنسخة اليومية بتتعمل بعد ما أي طلب يخلص لو آخر نسخة عدّى عليها يوم.
 */
class Backup
{
    public const KEEP = 14;

    private const MAX_AGE_SECONDS = 86400;

    public function dir(): string
    {
        return (string) config('services.backups.dir', storage_path('app/private/backups'));
    }

    /** نسخة متسقة من الداتابيز في الملف المطلوب (VACUUM INTO بياخد لقطة كاملة حتى والموقع شغال). */
    public function snapshotTo(string $file): void
    {
        if (! is_dir(dirname($file))) {
            mkdir(dirname($file), 0755, true);
        }
        if (is_file($file)) {
            unlink($file);
        }
        DB::statement('VACUUM INTO ?', [$file]);
    }

    public function create(): array
    {
        $file = $this->dir().'/wahdan-'.now()->format('Y-m-d_His').'.sqlite';
        $this->snapshotTo($file);
        $this->prune();

        return $this->describe($file);
    }

    /** @return array<int, array{name: string, size: int, at: string}> الأحدث الأول */
    public function list(): array
    {
        $files = glob($this->dir().'/wahdan-*.sqlite') ?: [];
        usort($files, fn ($a, $b) => filemtime($b) <=> filemtime($a));

        return array_map(fn ($f) => $this->describe($f), $files);
    }

    private function describe(string $file): array
    {
        return [
            'name' => basename($file),
            'size' => (int) filesize($file),
            'at' => date(DATE_ATOM, (int) filemtime($file)),
        ];
    }

    private function prune(): void
    {
        $files = glob($this->dir().'/wahdan-*.sqlite') ?: [];
        usort($files, fn ($a, $b) => filemtime($b) <=> filemtime($a));
        foreach (array_slice($files, self::KEEP) as $old) {
            @unlink($old);
        }
    }

    /** بيعمل نسخة لو مفيش نسخة من آخر 24 ساعة. آمن لو اتنادى من طلبات كتير في نفس الوقت. */
    public function ensureDaily(): void
    {
        $dir = $this->dir();
        $latest = 0;
        foreach (glob($dir.'/wahdan-*.sqlite') ?: [] as $f) {
            $latest = max($latest, (int) filemtime($f));
        }
        if (time() - $latest < self::MAX_AGE_SECONDS) {
            return;
        }

        if (! is_dir($dir)) {
            mkdir($dir, 0755, true);
        }
        $lock = fopen($dir.'/.lock', 'c');
        if ($lock === false || ! flock($lock, LOCK_EX | LOCK_NB)) {
            return; // طلب تاني بيعمل النسخة دلوقتي
        }
        try {
            $this->create();
        } catch (\Throwable $e) {
            Log::error('Daily backup failed: '.$e->getMessage());
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
