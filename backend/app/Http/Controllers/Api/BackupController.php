<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\Backup;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class BackupController extends Controller
{
    public function __construct(private Backup $backup, private AuditLogger $audit)
    {
    }

    public function index(): JsonResponse
    {
        return response()->json(['backups' => $this->backup->list(), 'keep' => Backup::KEEP]);
    }

    public function store(): JsonResponse
    {
        $this->backup->create();

        return $this->index();
    }

    /** نسخة جديدة دلوقتي تتحمّل على جهاز صاحب الورشة. */
    public function download(Request $request): BinaryFileResponse
    {
        $tmp = storage_path('app/private/tmp-backup-'.bin2hex(random_bytes(6)).'.sqlite');
        $this->backup->snapshotTo($tmp);
        $this->audit->log($request, 'backup_download', null, 'نسخة احتياطية', null, null, 'backup', 0);

        return response()
            ->download($tmp, 'wahdan-backup-'.now()->format('Y-m-d').'.sqlite', ['Content-Type' => 'application/octet-stream'])
            ->deleteFileAfterSend();
    }
}
