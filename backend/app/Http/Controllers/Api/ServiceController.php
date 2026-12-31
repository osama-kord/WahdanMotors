<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Service;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class ServiceController extends Controller
{
    private function serialize(Service $service): array
    {
        return [
            'id' => $service->id,
            'name_ar' => $service->name_ar,
            'name_en' => $service->name_en,
            'description_ar' => $service->description_ar,
            'description_en' => $service->description_en,
            'duration_minutes' => (int) $service->duration_minutes,
            'price' => $service->price,
            'is_active' => (bool) $service->is_active,
            'sort_order' => (int) $service->sort_order,
        ];
    }

    public function index(): JsonResponse
    {
        $services = Service::where('is_active', true)
            ->orderBy('sort_order')->orderBy('id')
            ->get()
            ->map(fn (Service $s) => $this->serialize($s))
            ->values();

        return response()->json($services);
    }

    public function adminIndex(): JsonResponse
    {
        $services = Service::orderBy('sort_order')->orderBy('id')
            ->get()
            ->map(fn (Service $s) => $this->serialize($s))
            ->values();

        return response()->json($services);
    }

    public function show(Service $service): JsonResponse
    {
        return response()->json($this->serialize($service));
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'name_ar' => ['required', 'string', 'max:120'],
            'name_en' => ['nullable', 'string', 'max:120'],
            'description_ar' => ['nullable', 'string'],
            'description_en' => ['nullable', 'string'],
            'duration_minutes' => ['nullable', 'integer', 'min:0'],
            'price' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $service = Service::create([
            'name_ar' => $v['name_ar'],
            'name_en' => $v['name_en'] ?? '',
            'description_ar' => $v['description_ar'] ?? '',
            'description_en' => $v['description_en'] ?? '',
            'duration_minutes' => $v['duration_minutes'] ?? 60,
            'price' => $v['price'] ?? null,
            'is_active' => $v['is_active'] ?? true,
            'sort_order' => $v['sort_order'] ?? 0,
        ]);

        return response()->json($this->serialize($service), 201);
    }

    public function update(Request $request, Service $service): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'name_ar' => ['sometimes', 'required', 'string', 'max:120'],
            'name_en' => ['sometimes', 'nullable', 'string', 'max:120'],
            'description_ar' => ['sometimes', 'nullable', 'string'],
            'description_en' => ['sometimes', 'nullable', 'string'],
            'duration_minutes' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'price' => ['sometimes', 'nullable', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        // خانة اتمسحت بترجع لنفس قيمة الإضافة
        $defaults = ['name_en' => '', 'description_ar' => '', 'description_en' => '', 'duration_minutes' => 60, 'is_active' => true, 'sort_order' => 0];
        $v = $validator->validated();
        foreach (['name_ar', 'name_en', 'description_ar', 'description_en', 'duration_minutes', 'price', 'is_active', 'sort_order'] as $field) {
            if (array_key_exists($field, $v)) {
                $service->{$field} = $v[$field] ?? $defaults[$field] ?? null;
            }
        }
        $service->save();

        return response()->json($this->serialize($service));
    }

    public function destroy(Service $service): JsonResponse
    {
        if ($service->bookings()->exists()) {
            return response()->json(['detail' => 'لا يمكن حذف خدمة عليها حجوزات'], 409);
        }

        $service->delete();

        return response()->json(['ok' => true]);
    }
}
