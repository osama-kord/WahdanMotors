<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Favorite;
use App\Support\PhoneNumber;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;

class FavoriteController extends Controller
{
    private function serialize(Favorite $favorite): array
    {
        return [
            'id' => $favorite->id,
            'name' => $favorite->name,
            'phone' => $favorite->phone,
            'car_type' => $favorite->car_type,
            'car_model' => $favorite->car_model,
            'plate_number' => $favorite->plate_number,
            'notes' => $favorite->notes,
            'created_at' => $favorite->created_at?->toIso8601String(),
        ];
    }

    private function phoneRule(): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail): void {
            if (! PhoneNumber::isValid((string) $value)) {
                $fail('رقم الهاتف غير صحيح');
            }
        };
    }

    public function index(Request $request): JsonResponse
    {
        $query = Favorite::orderByDesc('created_at')->orderByDesc('id');
        $search = trim((string) $request->query('search', ''));

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', '%'.$search.'%')
                    ->orWhere('phone', 'like', '%'.$search.'%')
                    ->orWhere('plate_number', 'like', '%'.$search.'%');
            });
        }

        return response()->json($query->get()->map(fn (Favorite $f) => $this->serialize($f))->values());
    }

    public function show(Favorite $favorite): JsonResponse
    {
        return response()->json($this->serialize($favorite));
    }

    public function store(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', $this->phoneRule()],
            'car_type' => ['required', 'string', 'max:80'],
            'car_model' => ['required', 'string', 'max:80'],
            'plate_number' => ['nullable', 'string', 'max:20'],
            'notes' => ['nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        $favorite = Favorite::create([
            'name' => $v['name'],
            'phone' => PhoneNumber::clean($v['phone']),
            'car_type' => $v['car_type'],
            'car_model' => $v['car_model'],
            'plate_number' => $v['plate_number'] ?? '',
            'notes' => $v['notes'] ?? '',
        ]);

        return response()->json($this->serialize($favorite), 201);
    }

    public function update(Request $request, Favorite $favorite): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name' => ['sometimes', 'required', 'string', 'max:120'],
            'phone' => ['sometimes', 'string', $this->phoneRule()],
            'car_type' => ['sometimes', 'required', 'string', 'max:80'],
            'car_model' => ['sometimes', 'required', 'string', 'max:80'],
            'plate_number' => ['sometimes', 'nullable', 'string', 'max:20'],
            'notes' => ['sometimes', 'nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json($validator->errors()->toArray(), 400);
        }

        $v = $validator->validated();

        if (array_key_exists('phone', $v)) {
            $favorite->phone = PhoneNumber::clean($v['phone']);
        }
        foreach (['name', 'car_type', 'car_model', 'plate_number', 'notes'] as $field) {
            if (array_key_exists($field, $v)) {
                $favorite->{$field} = $v[$field] ?? '';
            }
        }
        $favorite->save();

        return response()->json($this->serialize($favorite));
    }

    public function destroy(Favorite $favorite): JsonResponse
    {
        $favorite->delete();

        return response()->json(['ok' => true]);
    }
}
