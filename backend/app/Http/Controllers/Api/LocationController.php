<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Location;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class LocationController extends Controller
{
    /** رسالة واضحة لو اللينك مش لصفحة فيسبوك. */
    private const MESSAGES = [
        'facebook_url.url' => 'رابط الفيسبوك لازم يبدأ بـ https:// / The Facebook link must start with https://',
        'facebook_url.regex' => 'ده مش رابط صفحة فيسبوك / This is not a Facebook page link',
    ];
    private function serialize(Location $location, Request $request): array
    {
        $lang = str_contains((string) $request->header('Accept-Language', ''), 'en') ? 'en' : 'ar';

        return [
            'id' => $location->id,
            'name' => ($lang === 'en' && $location->name_en) ? $location->name_en : $location->name_ar,
            'name_ar' => $location->name_ar,
            'name_en' => $location->name_en,
            'address' => ($lang === 'en' && $location->address_en) ? $location->address_en : $location->address_ar,
            'address_ar' => $location->address_ar,
            'address_en' => $location->address_en,
            'phone' => $location->phone,
            'mobile' => $location->mobile ?: '',
            'whatsapp' => $location->whatsapp ?: '',
            'latitude' => $location->latitude,
            'longitude' => $location->longitude,
            'google_maps_url' => $location->google_maps_url,
            'facebook_url' => $location->facebook_url ?: '',
            'embed_url' => $location->embed_url,
            'is_active' => (bool) $location->is_active,
            'sort_order' => (int) $location->sort_order,
            'created_at' => $location->created_at?->toIso8601String(),
        ];
    }

    private function query()
    {
        return Location::orderBy('sort_order')->orderByDesc('created_at')->orderByDesc('id');
    }

    public function index(Request $request): JsonResponse
    {
        $items = $this->query()->where('is_active', true)->get()
            ->map(fn (Location $l) => $this->serialize($l, $request))->values();

        return response()->json($items);
    }

    public function adminIndex(Request $request): JsonResponse
    {
        $items = $this->query()->get()
            ->map(fn (Location $l) => $this->serialize($l, $request))->values();

        return response()->json($items);
    }

    public function show(Request $request, Location $location): JsonResponse
    {
        return response()->json($this->serialize($location, $request));
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'name_ar' => ['required', 'string', 'max:150'],
            'name_en' => ['nullable', 'string', 'max:150'],
            'address_ar' => ['required', 'string'],
            'address_en' => ['nullable', 'string'],
            'phone' => ['nullable', 'string', 'max:20'],
            'mobile' => ['nullable', 'string', 'max:20'],
            'whatsapp' => ['nullable', 'string', 'max:20'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'google_maps_url' => ['nullable', 'string'],
            'facebook_url' => ['nullable', 'url:http,https', 'max:255', 'regex:#^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)(/|$)#i'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ], self::MESSAGES);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $location = Location::create([
            'name_ar' => $v['name_ar'],
            'name_en' => $v['name_en'] ?? '',
            'address_ar' => $v['address_ar'],
            'address_en' => $v['address_en'] ?? '',
            'phone' => $v['phone'] ?? '',
            'mobile' => $v['mobile'] ?? '',
            'whatsapp' => $v['whatsapp'] ?? '',
            'latitude' => $v['latitude'] ?? null,
            'longitude' => $v['longitude'] ?? null,
            'google_maps_url' => $v['google_maps_url'] ?? '',
            'facebook_url' => $v['facebook_url'] ?? '',
            'is_active' => $v['is_active'] ?? true,
            'sort_order' => $v['sort_order'] ?? 0,
        ]);

        return response()->json($this->serialize($location, $request), 201);
    }

    public function update(Request $request, Location $location): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'name_ar' => ['sometimes', 'required', 'string', 'max:150'],
            'name_en' => ['sometimes', 'nullable', 'string', 'max:150'],
            'address_ar' => ['sometimes', 'required', 'string'],
            'address_en' => ['sometimes', 'nullable', 'string'],
            'phone' => ['sometimes', 'nullable', 'string', 'max:20'],
            'mobile' => ['sometimes', 'nullable', 'string', 'max:20'],
            'whatsapp' => ['sometimes', 'nullable', 'string', 'max:20'],
            'latitude' => ['sometimes', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'nullable', 'numeric', 'between:-180,180'],
            'google_maps_url' => ['sometimes', 'nullable', 'string'],
            'facebook_url' => ['sometimes', 'nullable', 'url:http,https', 'max:255', 'regex:#^https?://([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me)(/|$)#i'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0'],
        ], self::MESSAGES);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();
        $stringFields = ['name_en', 'address_en', 'phone', 'mobile', 'whatsapp', 'google_maps_url', 'facebook_url'];
        foreach (['name_ar', 'name_en', 'address_ar', 'address_en', 'phone', 'mobile', 'whatsapp', 'latitude', 'longitude', 'google_maps_url', 'facebook_url', 'is_active', 'sort_order'] as $field) {
            if (array_key_exists($field, $v)) {
                $location->{$field} = $v[$field] ?? (in_array($field, $stringFields, true) ? '' : ['is_active' => true, 'sort_order' => 0][$field] ?? null);
            }
        }
        $location->save();

        return response()->json($this->serialize($location, $request));
    }

    public function destroy(Location $location): JsonResponse
    {
        $location->delete();

        return response()->json(['ok' => true]);
    }
}
