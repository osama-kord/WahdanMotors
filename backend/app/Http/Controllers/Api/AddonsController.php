<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\WorkshopSettings;
use App\Services\AuditLogger;
use App\Support\AddonsCatalog;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AddonsController extends Controller
{
    public function __construct(private AuditLogger $audit)
    {
    }

    private function payload(): array
    {
        return [
            'addons' => AddonsCatalog::flags(),
            'labels' => AddonsCatalog::labels(),
            'catalog' => AddonsCatalog::catalog(),
        ];
    }

    public function index(): JsonResponse
    {
        return response()->json($this->payload());
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->input('addons', $request->all());
        if (! is_array($data) || $data === []) {
            return response()->json(['detail' => UiLang::tr($request,
                'ابعت الإضافات اللي عايز تغيّرها',
                'Send the add-ons you want to change')], 400);
        }

        $known = [];
        foreach (AddonsCatalog::LIST as $spec) {
            $known[$spec['key']] = $spec;
        }
        foreach ($data as $key => $value) {
            if (! isset($known[$key]) || ! is_bool($value)) {
                return response()->json(['detail' => UiLang::tr($request,
                    'إضافة غير معروفة أو قيمة مش صحيحة (لازم تشغيل أو إيقاف)',
                    'Unknown add-on or invalid value (must be on or off)')], 400);
            }
        }

        $s = WorkshopSettings::getSolo();
        foreach ($data as $key => $value) {
            $spec = $known[$key];
            $old = (bool) $s->{$spec['field']};
            if ($old === $value) {
                continue;
            }
            $s->{$spec['field']} = $value;
            $s->save();
            $this->audit->log($request, 'addon_toggle', $s, $spec['ar'],
                [$key => $old], [$key => $value], 'addon', $s->id);
        }

        return response()->json($this->payload());
    }
}
