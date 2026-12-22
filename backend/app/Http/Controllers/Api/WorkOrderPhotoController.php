<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkOrder;
use App\Models\WorkOrderPhoto;
use App\Services\AuditLogger;
use App\Support\ImageUpload;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

/** صور أمر الشغل: الفني يصوّر المشكلة عند الاستلام وبعد التصليح من الموبايل. */
class WorkOrderPhotoController extends Controller
{
    public const MAX_PHOTOS = 40;

    public function __construct(private AuditLogger $audit)
    {
    }

    public static function serialize(WorkOrderPhoto $p): array
    {
        return [
            'id' => $p->id,
            'stage' => $p->stage,
            'stage_label' => WorkOrderPhoto::STAGES[$p->stage] ?? $p->stage,
            'url' => $p->url,
            'thumb_url' => ImageUpload::thumbUrl($p->path),
            'caption' => $p->caption,
            'created_at' => $p->created_at?->toIso8601String(),
        ];
    }

    public function index(WorkOrder $workOrder): JsonResponse
    {
        return response()->json($workOrder->photos->map(fn ($p) => self::serialize($p))->values());
    }

    public function store(Request $request, WorkOrder $workOrder): JsonResponse
    {
        $file = $request->file('image');
        if ($file === null) {
            return response()->json(['detail' => UiLang::tr($request, 'اختار صورة', 'Choose a photo')], 400);
        }
        if (Validator::make(['image' => $file], ['image' => ImageUpload::rules()])->fails()) {
            return response()->json(['detail' => UiLang::tr($request,
                'الملف لازم يكون صورة JPG أو PNG أو WebP (حد أقصى 5 ميجا).',
                'The file must be a JPG, PNG or WebP image (5 MB max).')], 400);
        }
        $stage = (string) $request->input('stage', 'before');
        if (! array_key_exists($stage, WorkOrderPhoto::STAGES)) {
            $stage = 'before';
        }
        if ($workOrder->photos()->count() >= self::MAX_PHOTOS) {
            return response()->json(['detail' => UiLang::tr($request,
                'الحد الأقصى '.self::MAX_PHOTOS.' صورة لأمر الشغل الواحد',
                'A maximum of '.self::MAX_PHOTOS.' photos per work order')], 400);
        }

        $photo = WorkOrderPhoto::create([
            'work_order_id' => $workOrder->id,
            'stage' => $stage,
            'path' => ImageUpload::store($file, 'work-orders', $request->file('thumb')),
            'caption' => mb_substr(trim((string) ($request->input('caption') ?? '')), 0, 200),
        ]);
        $this->audit->log($request, 'work_order_photo', $workOrder, $workOrder->number, null,
            ['added' => $photo->id, 'stage' => $stage]);

        return response()->json(self::serialize($photo), 201);
    }

    public function update(Request $request, WorkOrder $workOrder, int $photo): JsonResponse
    {
        $row = WorkOrderPhoto::where('work_order_id', $workOrder->id)->findOrFail($photo);
        if ($request->has('caption')) {
            $row->caption = mb_substr(trim((string) $request->input('caption')), 0, 200);
        }
        if ($request->has('stage') && array_key_exists((string) $request->input('stage'), WorkOrderPhoto::STAGES)) {
            $row->stage = (string) $request->input('stage');
        }
        $row->save();

        return response()->json(self::serialize($row));
    }

    public function destroy(Request $request, WorkOrder $workOrder, int $photo): JsonResponse
    {
        $row = WorkOrderPhoto::where('work_order_id', $workOrder->id)->findOrFail($photo);
        ImageUpload::delete($row->path);
        $this->audit->log($request, 'work_order_photo', $workOrder, $workOrder->number, ['removed' => $row->id], null);
        $row->delete();

        return response()->json(null, 204);
    }
}
