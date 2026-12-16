<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Offer;
use App\Support\ImageUpload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

/** العروض: العامة بترجع اللي ساري النهارده بس، واللوحة بتشوف الكل بحالته. */
class OfferController extends Controller
{
    private const TEXT_FIELDS = ['title_en', 'description_ar', 'description_en'];

    private function serialize(Offer $offer, bool $admin = false): array
    {
        $data = [
            'id' => $offer->id,
            'title_ar' => $offer->title_ar,
            'title_en' => $offer->title_en,
            'description_ar' => $offer->description_ar ?? '',
            'description_en' => $offer->description_en ?? '',
            'image' => $offer->image ? '/uploads/'.$offer->image : null,
            'price' => $offer->price,
            'old_price' => $offer->old_price,
            'service_id' => $offer->service_id,
            'service_name_ar' => $offer->service?->name_ar,
            'service_name_en' => $offer->service?->name_en,
            'starts_on' => $offer->starts_on?->toDateString(),
            'ends_on' => $offer->ends_on?->toDateString(),
        ];
        if ($admin) {
            $data += [
                'is_active' => (bool) $offer->is_active,
                'sort_order' => (int) $offer->sort_order,
                'status' => $offer->status(),
            ];
        }

        return $data;
    }

    private function query()
    {
        return Offer::with('service:id,name_ar,name_en')
            ->orderBy('sort_order')->orderByDesc('created_at')->orderByDesc('id');
    }

    public function index(): JsonResponse
    {
        $items = $this->query()->live()->get()->map(fn (Offer $o) => $this->serialize($o))->values();

        return response()->json($items);
    }

    public function adminIndex(): JsonResponse
    {
        $items = $this->query()->get()->map(fn (Offer $o) => $this->serialize($o, true))->values();

        return response()->json($items);
    }

    private function rules(bool $partial): array
    {
        $s = $partial ? ['sometimes'] : [];

        return [
            'title_ar' => [...$s, 'required', 'string', 'max:150'],
            'title_en' => [...$s, 'nullable', 'string', 'max:150'],
            'description_ar' => [...$s, 'nullable', 'string', 'max:2000'],
            'description_en' => [...$s, 'nullable', 'string', 'max:2000'],
            'price' => [...$s, 'nullable', 'numeric', 'min:0', 'max:9999999'],
            'old_price' => [...$s, 'nullable', 'numeric', 'min:0', 'max:9999999'],
            'service_id' => [...$s, 'nullable', 'integer', 'exists:services,id'],
            'starts_on' => [...$s, 'nullable', 'date_format:Y-m-d'],
            'ends_on' => [...$s, 'nullable', 'date_format:Y-m-d'],
            'is_active' => [...$s, 'nullable', 'boolean'],
            'sort_order' => [...$s, 'nullable', 'integer', 'min:0'],
            'image' => [...$s, 'nullable', ...ImageUpload::rules()],
            'remove_image' => ['nullable', 'boolean'],
        ];
    }

    /** الفورم بيبعت multipart، فالخانات الفاضية بتيجي "" ولازم تبقى null. */
    private function normalize(Request $request): void
    {
        foreach (['is_active', 'remove_image'] as $b) {
            if ($request->exists($b)) {
                $request->merge([$b => $request->boolean($b)]);
            }
        }
        foreach (['price', 'old_price', 'service_id', 'starts_on', 'ends_on', 'sort_order'] as $f) {
            if ($request->exists($f) && $request->input($f) === '') {
                $request->merge([$f => null]);
            }
        }
    }

    /** رسالة عربي/إنجليزي لو التواريخ أو الأسعار مش منطقية. */
    private function crossCheck(array $merged, Request $request): ?JsonResponse
    {
        $en = str_contains((string) $request->header('Accept-Language', ''), 'en');
        if (! empty($merged['starts_on']) && ! empty($merged['ends_on']) && $merged['ends_on'] < $merged['starts_on']) {
            return response()->json(['ends_on' => [$en ? 'The end date must be on or after the start date.' : 'تاريخ النهاية لازم يكون بعد تاريخ البداية أو نفس اليوم.']], 400);
        }
        if (isset($merged['price'], $merged['old_price']) && $merged['old_price'] !== null && $merged['price'] !== null
            && (float) $merged['old_price'] <= (float) $merged['price']) {
            return response()->json(['old_price' => [$en ? 'The price before the offer must be higher than the offer price.' : 'السعر قبل العرض لازم يكون أعلى من سعر العرض.']], 400);
        }

        return null;
    }

    public function store(Request $request): JsonResponse
    {
        $this->normalize($request);
        $validator = Validator::make($request->all(), $this->rules(false));
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        if ($err = $this->crossCheck($v, $request)) {
            return $err;
        }

        $offer = new Offer;
        foreach (array_keys($this->rules(false)) as $field) {
            if (in_array($field, ['image', 'remove_image'], true)) {
                continue;
            }
            $offer->{$field} = $v[$field] ?? (in_array($field, self::TEXT_FIELDS, true) ? '' : null);
        }
        $offer->is_active = $v['is_active'] ?? true;
        $offer->sort_order = $v['sort_order'] ?? 0;
        if ($request->hasFile('image')) {
            $offer->image = $request->file('image')->store('offers', 'uploads');
        }
        $offer->save();

        return response()->json($this->serialize($offer->load('service'), true), 201);
    }

    public function update(Request $request, Offer $offer): JsonResponse
    {
        $this->normalize($request);
        $validator = Validator::make($request->all(), $this->rules(true));
        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }
        $v = $validator->validated();
        $current = [
            'starts_on' => $offer->starts_on?->toDateString(), 'ends_on' => $offer->ends_on?->toDateString(),
            'price' => $offer->price, 'old_price' => $offer->old_price,
        ];
        if ($err = $this->crossCheck(array_merge($current, array_intersect_key($v, $current)), $request)) {
            return $err;
        }

        foreach (array_keys($this->rules(true)) as $field) {
            if (in_array($field, ['image', 'remove_image'], true) || ! array_key_exists($field, $v)) {
                continue;
            }
            $offer->{$field} = $v[$field] ?? match (true) {
                in_array($field, self::TEXT_FIELDS, true) => '',
                $field === 'is_active' => true,
                $field === 'sort_order' => 0,
                default => null,
            };
        }

        if ($request->hasFile('image') || ! empty($v['remove_image'])) {
            if ($offer->image) {
                Storage::disk('uploads')->delete($offer->image);
            }
            $offer->image = $request->hasFile('image') ? $request->file('image')->store('offers', 'uploads') : null;
        }
        $offer->save();

        return response()->json($this->serialize($offer->load('service'), true));
    }

    public function destroy(Offer $offer): JsonResponse
    {
        if ($offer->image) {
            Storage::disk('uploads')->delete($offer->image);
        }
        $offer->delete();

        return response()->json(['ok' => true]);
    }
}
