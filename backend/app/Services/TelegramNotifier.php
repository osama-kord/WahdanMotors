<?php

namespace App\Services;

use App\Support\AppSettings;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * إشعارات صاحب الورشة على تيليجرام. البوت بيتعمل مرة واحدة من BotFather،
 * والتوكن بيتحط من لوحة التحكم. كل موبايل بيتربط بزرار Start على لينك فيه كود.
 */
class TelegramNotifier
{
    public function token(): string
    {
        return (string) (AppSettings::get('telegram_token') ?: config('services.telegram.token', ''));
    }

    /** @return array<int, array{id: string, name: string}> */
    public function chats(): array
    {
        $chats = AppSettings::get('telegram_chats', []);

        return is_array($chats) ? array_values($chats) : [];
    }

    public function isReady(): bool
    {
        return $this->token() !== '' && $this->chats() !== [];
    }

    private function call(string $method, array $params = [], ?string $token = null): ?array
    {
        $token ??= $this->token();
        if ($token === '') {
            return null;
        }
        try {
            $response = Http::timeout(10)->asForm()->post("https://api.telegram.org/bot{$token}/{$method}", $params);
            $json = $response->json();

            return is_array($json) ? $json : null;
        } catch (\Throwable $e) {
            Log::warning("Telegram {$method} failed: ".$e->getMessage());

            return null;
        }
    }

    /** اسم البوت (username) لو التوكن صحيح، وإلا null. */
    public function botUsername(?string $token = null): ?string
    {
        $r = $this->call('getMe', [], $token);

        return ($r['ok'] ?? false) ? ($r['result']['username'] ?? null) : null;
    }

    public function sendTo(string $chatId, string $text): bool
    {
        $r = $this->call('sendMessage', ['chat_id' => $chatId, 'text' => $text]);
        if (! ($r['ok'] ?? false)) {
            Log::warning('Telegram send failed: '.substr(json_encode($r) ?: '', 0, 200));

            return false;
        }

        return true;
    }

    /** بيبعت لكل الموبايلات المربوطة؛ true لو وصل لواحد على الأقل. */
    public function send(string $text): bool
    {
        $any = false;
        foreach ($this->chats() as $chat) {
            $any = $this->sendTo((string) $chat['id'], $text) || $any;
        }

        return $any;
    }

    /**
     * بيدوّر في آخر الرسايل اللي وصلت للبوت على "/start <code>".
     *
     * @return array{id: string, name: string}|null
     */
    public function findStart(string $code): ?array
    {
        $r = $this->call('getUpdates', ['allowed_updates' => json_encode(['message'])]);
        if (! ($r['ok'] ?? false)) {
            return null;
        }
        foreach (array_reverse($r['result'] ?? []) as $update) {
            $msg = $update['message'] ?? null;
            if (! is_array($msg) || trim((string) ($msg['text'] ?? '')) !== '/start '.$code) {
                continue;
            }
            $chat = $msg['chat'] ?? [];
            $name = trim(($chat['first_name'] ?? '').' '.($chat['last_name'] ?? '')) ?: ($chat['username'] ?? $chat['title'] ?? '');

            return ['id' => (string) $chat['id'], 'name' => $name];
        }

        return null;
    }
}
