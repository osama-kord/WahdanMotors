<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\Backup;
use Illuminate\Database\Migrations\Migrator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;

/**
 * تحديث جداول قاعدة البيانات على الاستضافة اللي مفيهاش artisan.
 * بعد رفع ملفات migration جديدة، الأدمن بينادي POST هنا: بياخد نسخة احتياطية الأول وبعدين migrate.
 */
class SystemController extends Controller
{
    public function __construct(private Migrator $migrator, private Backup $backup, private AuditLogger $audit)
    {
    }

    /** @return string[] أسماء الـ migrations اللي لسه متشغلتش */
    private function pending(): array
    {
        $files = $this->migrator->getMigrationFiles([database_path('migrations')]);
        $repo = $this->migrator->getRepository();
        $ran = $repo->repositoryExists() ? $repo->getRan() : [];

        return array_values(array_diff(array_keys($files), $ran));
    }

    public function migrations(): JsonResponse
    {
        return response()->json(['pending' => $this->pending()]);
    }

    public function migrate(Request $request): JsonResponse
    {
        $pending = $this->pending();
        if ($pending === []) {
            return response()->json(['ran' => [], 'pending' => []]);
        }
        $backup = $this->backup->create();
        Artisan::call('migrate', ['--force' => true]);
        $output = Artisan::output();
        $this->audit->log($request, 'system_migrate', null, implode(', ', $pending), null, null, 'system', 0);

        return response()->json([
            'ran' => array_values(array_diff($pending, $this->pending())),
            'pending' => $this->pending(),
            'backup' => $backup['name'],
            'output' => trim($output),
        ]);
    }
}
