<?php

namespace App\Http\Controllers\Api;

use App\Support\PhoneNumber;
use App\Http\Controllers\Controller;
use App\Models\Location;
use App\Models\SiteContent;
use App\Models\WorkshopSettings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * بيانات الموقع العامة: العنوان والتليفون والخريطة ومواعيد العمل.
 */
class SiteInfoController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        $lang = strtolower((string) ($request->query('lang') ?: 'ar'));
        $location = Location::where('is_active', true)
            ->orderBy('sort_order')->orderByDesc('created_at')->first();
        $settings = WorkshopSettings::getSolo();

        $locationData = null;
        if ($location) {
            $en = $lang === 'en';
            $locationData = [
                'id' => $location->id,
                'name' => ($en && $location->name_en) ? $location->name_en : $location->name_ar,
                'address' => ($en && $location->address_en) ? $location->address_en : $location->address_ar,
                'phone' => $location->phone ?: '',
                'mobile' => $location->mobile ?: '',
                'whatsapp' => $location->whatsapp ?: '',
                'latitude' => $location->latitude !== null ? (string) $location->latitude : null,
                'longitude' => $location->longitude !== null ? (string) $location->longitude : null,
                'google_maps_url' => $location->google_maps_url ?: '',
                'facebook_url' => $location->facebook_url ?: '',
                'embed_url' => $location->embed_url,
            ];
        }

        $content = SiteContent::getSolo();
        $phone = $locationData['phone'] ?? '';
        $mobile = $locationData['mobile'] ?? '';

        return response()->json([
            'location' => $locationData,
            'phone' => $phone,
            'mobile' => $mobile,
            'facebook' => $locationData['facebook_url'] ?? '',
            // الواتساب: الرقم المخصص له، وإلا الموبايل. الأرضي مالوش واتساب، فلو مفيش موبايل بيرجع فاضي والزرار يستخبى
            'whatsapp' => ($locationData['whatsapp'] ?? '') ?: ($mobile ?: (PhoneNumber::kind($phone) === 'mobile' ? $phone : '')),
            'hours' => [
                'open_time' => substr((string) $settings->open_time, 0, 5),
                'close_time' => substr((string) $settings->close_time, 0, 5),
                'working_days' => array_map('intval', $settings->dayList()),
            ],
            'opening_hours' => $settings->getHours(),
            'published' => (bool) $content->is_published,
            'content' => $content->toApiArray(includeMeta: false),
        ]);
    }
}
