<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AuditLogger;
use App\Services\TelegramNotifier;
use App\Services\WhatsAppService;
use App\Support\AppSettings;
use App\Support\UiLang;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** ربط موبايل صاحب الورشة بإشعارات الحجوزات الجديدة (تيليجرام). */
class NotificationsController extends Controller
{
    public function __construct(private TelegramNotifier $telegram, private AuditLogger $audit)
    {
    }

    private function payload(): array
    {
        return [
            'telegram' => [
                'has_token' => $this->telegram->token() !== '',
                'bot' => AppSettings::get('telegram_bot'),
                'chats' => $this->telegram->chats(),
            ],
            'callmebot' => [
                'configured' => (string) config('services.callmebot.apikey', '') !== ''
                    && (string) config('services.callmebot.phone', '') !== '',
            ],
        ];
    }

    public function show(): JsonResponse
    {
        return response()->json($this->payload());
    }

    public function setToken(Request $request): JsonResponse
    {
        $token = trim((string) $request->input('token', ''));
        if ($token === '') {
            AppSettings::put(['telegram_token' => null, 'telegram_bot' => null, 'telegram_chats' => null, 'telegram_link_code' => null]);
            $this->audit->log($request, 'settings_update', null, 'إشعارات تيليجرام: إيقاف البوت', objectType: 'settings');

            return response()->json($this->payload());
        }
        if (! preg_match('/^\d+:[A-Za-z0-9_-]{20,}$/', $token)) {
            return response()->json(['detail' => UiLang::tr($request,
                'التوكن شكله مش صحيح. انسخه زي ما هو من BotFather.',
                'That token does not look right. Copy it exactly from BotFather.')], 400);
        }
        $bot = $this->telegram->botUsername($token);
        if ($bot === null) {
            return response()->json(['detail' => UiLang::tr($request,
                'تيليجرام رفض التوكن ده. اتأكد إنك نسخته كامل.',
                'Telegram rejected this token. Make sure you copied all of it.')], 400);
        }
        AppSettings::put(['telegram_token' => $token, 'telegram_bot' => $bot]);
        $this->audit->log($request, 'settings_update', null, "إشعارات تيليجرام: ربط البوت @{$bot}", objectType: 'settings');

        return response()->json($this->payload());
    }

    /** لينك فيه كود؛ صاحب الموبايل بيفتحه ويدوس Start. */
    public function startLink(Request $request): JsonResponse
    {
        $bot = AppSettings::get('telegram_bot');
        if (! $bot || $this->telegram->token() === '') {
            return response()->json(['detail' => UiLang::tr($request,
                'حط توكن البوت الأول.', 'Add the bot token first.')], 400);
        }
        $code = Str::lower(Str::random(10));
        AppSettings::put(['telegram_link_code' => $code]);

        return response()->json(['url' => "https://t.me/{$bot}?start={$code}"]);
    }

    public function checkLink(Request $request): JsonResponse
    {
        $code = (string) AppSettings::get('telegram_link_code', '');
        $chat = $code !== '' ? $this->telegram->findStart($code) : null;
        if ($chat === null) {
            return response()->json(['linked' => false] + $this->payload());
        }

        $chats = array_values(array_filter($this->telegram->chats(), fn ($c) => (string) $c['id'] !== $chat['id']));
        $chats[] = $chat;
        AppSettings::put(['telegram_chats' => $chats, 'telegram_link_code' => null]);
        $this->telegram->sendTo($chat['id'], '✅ تمام! هيوصلك هنا إشعار مع كل حجز جديد على موقع وهدان موتورز.');
        $this->audit->log($request, 'settings_update', null, 'إشعارات تيليجرام: إضافة موبايل '.($chat['name'] ?? ''), objectType: 'settings');

        return response()->json(['linked' => true] + $this->payload());
    }

    public function removeChat(Request $request, string $chatId): JsonResponse
    {
        $gone = collect($this->telegram->chats())->firstWhere('id', $chatId);
        $chats = array_values(array_filter($this->telegram->chats(), fn ($c) => (string) $c['id'] !== $chatId));
        AppSettings::put(['telegram_chats' => $chats ?: null]);
        $this->audit->log($request, 'settings_update', null, 'إشعارات تيليجرام: شيل موبايل '.($gone['name'] ?? ''), objectType: 'settings');

        return response()->json($this->payload());
    }

    public function test(WhatsAppService $whatsapp): JsonResponse
    {
        return response()->json(['sent' => $whatsapp->notifyOwner('🧪 رسالة تجربة من موقع وهدان موتورز. الإشعارات شغالة.')]);
    }
}
