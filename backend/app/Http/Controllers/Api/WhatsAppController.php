<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\WhatsAppService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class WhatsAppController extends Controller
{
    public function __construct(private WhatsAppService $whatsapp)
    {
    }

    public function send(Request $request): JsonResponse
    {
        $phone = trim((string) $request->input('phone', ''));
        $message = trim((string) $request->input('message', ''));

        if ($phone === '' || $message === '') {
            return response()->json(['detail' => 'رقم الهاتف والرسالة مطلوبان'], 400);
        }

        $result = $this->whatsapp->send($phone, $message);

        if ($result['ok']) {
            return response()->json(['ok' => true, 'detail' => $result['detail'] ?? null]);
        }

        return response()->json(['ok' => false, 'error' => $result['error'] ?? 'فشل الإرسال'], 400);
    }

    public function test(): JsonResponse
    {
        $sent = $this->whatsapp->notifyOwner('🧪 اختبار: وهدان موتورز — الإشعارات شغّالة!');

        return response()->json(['sent' => $sent]);
    }
}
