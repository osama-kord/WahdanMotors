<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WhatsAppService
{
    public function sendViaCallMeBot(string $phone, string $message): bool
    {
        $apikey = (string) config('services.callmebot.apikey', '');
        if ($apikey === '') {
            Log::warning('CALLMEBOT_APIKEY not set — WhatsApp not sent');

            return false;
        }

        // الخدمة دي عايزة الرقم بكود البلد زي ما هو في .env
        $phone = str_replace([' ', '-'], '', $phone);

        try {
            $response = Http::timeout(10)->get('https://api.callmebot.com/whatsapp.php', [
                'phone' => $phone,
                'text' => $message,
                'apikey' => $apikey,
            ]);

            if ($response->successful() && str_contains($response->body(), 'Message Sent')) {
                Log::info('WhatsApp sent to '.$phone);

                return true;
            }

            Log::warning('CallMeBot unexpected response ('.$response->status().'): '.substr($response->body(), 0, 200));

            return false;
        } catch (\Throwable $e) {
            Log::error('WhatsApp send failed: '.$e->getMessage());

            return false;
        }
    }

    /**
     * إشعار لصاحب الورشة: تيليجرام لو متربط، وواتساب (CallMeBot) لو متظبط في .env.
     * true لو وصل من أي طريق.
     */
    public function notifyOwner(string $message): bool
    {
        $sent = false;

        $telegram = app(TelegramNotifier::class);
        if ($telegram->isReady()) {
            $sent = $telegram->send($message);
        }

        $phone = (string) config('services.callmebot.phone', '');
        if ($phone !== '' && (string) config('services.callmebot.apikey', '') !== '') {
            $sent = $this->sendViaCallMeBot($phone, $message) || $sent;
        }

        return $sent;
    }

    /** نفس notifyOwner بس بعد ما الرد يوصل للعميل، عشان الحجز ميستناش الإنترنت. */
    public function notifyOwnerLater(string $message): void
    {
        app()->terminating(fn () => $this->notifyOwner($message));
    }

    /**
     * @return array{ok: bool, detail?: mixed, error?: string}
     */
    public function send(string $phone, string $message): array
    {
        $apiUrl = (string) config('services.whatsapp.api_url', '');
        $token = (string) config('services.whatsapp.token', '');

        if ($apiUrl !== '' && $token !== '') {
            $digits = preg_replace('/\D+/', '', $phone) ?? '';
            if (str_starts_with($digits, '0')) {
                $digits = '20'.substr($digits, 1);
            }

            try {
                $response = Http::timeout(15)
                    ->withToken($token)
                    ->post($apiUrl, [
                        'to' => $digits,
                        'type' => 'text',
                        'text' => ['body' => $message],
                    ]);

                if ($response->successful()) {
                    return ['ok' => true, 'detail' => $response->json()];
                }

                return ['ok' => false, 'error' => 'HTTP '.$response->status()];
            } catch (\Throwable $e) {
                Log::error('WhatsApp send failed: '.$e->getMessage());

                return ['ok' => false, 'error' => $e->getMessage()];
            }
        }

        if ($this->sendViaCallMeBot($phone, $message)) {
            return ['ok' => true, 'detail' => null];
        }

        $apikey = (string) config('services.callmebot.apikey', '');

        return [
            'ok' => false,
            'error' => $apikey === '' ? 'whatsapp_not_configured' : 'فشل الإرسال',
        ];
    }
}
