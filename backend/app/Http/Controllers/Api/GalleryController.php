<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\GalleryItem;
use App\Support\ImageUpload;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

class GalleryController extends Controller
{
    private function serialize(GalleryItem $item): array
    {
        return [
            'id' => $item->id,
            'kind' => $item->kind,
            'title_ar' => $item->title_ar,
            'title_en' => $item->title_en,
            'image' => $item->image ? '/uploads/'.$item->image : null,
            'video_url' => $item->video_url,
            'embed_url' => $item->embed_url,
            'is_active' => (bool) $item->is_active,
            'sort_order' => (int) $item->sort_order,
        ];
    }

    private function query()
    {
        return GalleryItem::orderBy('sort_order')->orderByDesc('created_at')->orderByDesc('id');
    }

    public function index(): JsonResponse
    {
        $items = $this->query()->where('is_active', true)->get()
            ->map(fn (GalleryItem $i) => $this->serialize($i))->values();

        return response()->json($items);
    }

    public function adminIndex(): JsonResponse
    {
        $items = $this->query()->get()
            ->map(fn (GalleryItem $i) => $this->serialize($i))->values();

        return response()->json($items);
    }

    public function show(GalleryItem $gallery): JsonResponse
    {
        return response()->json($this->serialize($gallery));
    }

    public function store(Request $request): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'kind' => ['nullable', 'string', 'in:photo,video'],
            'title_ar' => ['required', 'string', 'max:150'],
            'title_en' => ['nullable', 'string', 'max:150'],
            'video_url' => ['nullable', 'string'],
            'is_active' => ['nullable', 'boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
            'image' => ['nullable', ...ImageUpload::rules()],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $kind = $v['kind'] ?? 'photo';
        $videoUrl = trim((string) ($v['video_url'] ?? ''));
        if ($kind === 'video' && $videoUrl !== '' && GalleryItem::videoEmbedUrl($videoUrl) === '') {
            return response()->json([
                'video_url' => ['رابط الفيديو غير صالح. الصق رابط يوتيوب صحيح (watch أو shorts أو youtu.be) أو رابط فيسبوك.'],
            ], 400);
        }

        $path = null;
        if ($request->hasFile('image')) {
            $path = $request->file('image')->store('gallery', 'uploads');
        }

        $item = GalleryItem::create([
            'kind' => $v['kind'] ?? 'photo',
            'title_ar' => $v['title_ar'],
            'title_en' => $v['title_en'] ?? '',
            'image' => $path,
            'video_url' => $v['video_url'] ?? '',
            'is_active' => $v['is_active'] ?? true,
            'sort_order' => $v['sort_order'] ?? 0,
        ]);

        return response()->json($this->serialize($item), 201);
    }

    public function update(Request $request, GalleryItem $gallery): JsonResponse
    {
        if ($request->exists('is_active')) {
            $request->merge(['is_active' => $request->boolean('is_active')]);
        }

        $validator = Validator::make($request->all(), [
            'kind' => ['sometimes', 'nullable', 'string', 'in:photo,video'],
            'title_ar' => ['sometimes', 'required', 'string', 'max:150'],
            'title_en' => ['sometimes', 'nullable', 'string', 'max:150'],
            'video_url' => ['sometimes', 'nullable', 'string'],
            'is_active' => ['sometimes', 'nullable', 'boolean'],
            'sort_order' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'image' => ['sometimes', 'nullable', ...ImageUpload::rules()],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $effectiveKind = $v['kind'] ?? $gallery->kind;
        $effectiveVideoUrl = array_key_exists('video_url', $v)
            ? trim((string) ($v['video_url'] ?? ''))
            : (string) $gallery->video_url;
        if ($effectiveKind === 'video' && $effectiveVideoUrl !== '' && GalleryItem::videoEmbedUrl($effectiveVideoUrl) === '') {
            return response()->json([
                'video_url' => ['رابط الفيديو غير صالح. الصق رابط يوتيوب صحيح (watch أو shorts أو youtu.be) أو رابط فيسبوك.'],
            ], 400);
        }

        foreach (['kind', 'title_ar', 'title_en', 'video_url', 'is_active', 'sort_order'] as $field) {
            if (array_key_exists($field, $v)) {
                $gallery->{$field} = $v[$field] ?? ($field === 'title_en' || $field === 'video_url' ? '' : $v[$field]);
            }
        }

        if ($request->hasFile('image')) {
            if ($gallery->image) {
                Storage::disk('uploads')->delete($gallery->image);
            }
            $gallery->image = $request->file('image')->store('gallery', 'uploads');
        }

        $gallery->save();

        return response()->json($this->serialize($gallery));
    }

    public function destroy(GalleryItem $gallery): JsonResponse
    {
        if ($gallery->image) {
            Storage::disk('uploads')->delete($gallery->image);
        }

        $gallery->delete();

        return response()->json(['ok' => true]);
    }
}
