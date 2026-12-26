<?php

namespace App\Support;

use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

/** إيميلات الحساب: كود الاسترجاع وتنبيهات الأمان. بتتبعت بعد ما الرد يوصل، فالشاشة مبتستناش. */
class AccountMail
{
    public static function resetCode(string $email, string $code): void
    {
        self::send($email, 'كود استرجاع كلمة المرور — وهدان موتورز',
            "كود استرجاع كلمة المرور الخاص بك في وهدان موتورز هو: {$code}\n\n"
            ."الكود صالح لمدة 10 دقائق فقط. إذا لم تطلب استرجاع كلمة المرور، تجاهل هذا الإيميل.\n\n"
            ."Your Wahdan Motors password reset code is: {$code} (valid for 10 minutes).");
    }

    public static function passwordChanged(?string $email, string $username): void
    {
        self::send($email, 'تم تغيير كلمة المرور — وهدان موتورز',
            "تم تغيير كلمة المرور لحسابك ({$username}) في لوحة تحكم وهدان موتورز، وتم تسجيل الخروج من الأجهزة الأخرى.\n\n"
            ."إذا لم تكن أنت، استرجع حسابك فورًا من هنا:\n".url('/forgot')."\n\n"
            ."Your Wahdan Motors password was changed. If this was not you, reset it now using the link above.");
    }

    /** بيروح على الإيميل القديم، عشان صاحبه يعرف لو حد تاني غيّره */
    public static function emailChanged(?string $oldEmail, string $username): void
    {
        self::send($oldEmail, 'تم تغيير إيميل الحساب — وهدان موتورز',
            "تم تغيير الإيميل المسجّل لحسابك ({$username}) في لوحة تحكم وهدان موتورز، ولن تصل رسائل الحساب إلى هذا الإيميل بعد الآن.\n\n"
            ."إذا لم تكن أنت، تواصل مع مدير الموقع فورًا.\n\n"
            .'The email on your Wahdan Motors account was changed. If this was not you, contact the site admin now.');
    }

    private static function send(?string $email, string $subject, string $text): void
    {
        if (! $email) {
            return;
        }

        dispatch(function () use ($email, $subject, $text) {
            try {
                Mail::raw($text, fn ($message) => $message->to($email)->subject($subject));
            } catch (\Throwable $e) {
                Log::error('Account mail failed: '.$e->getMessage());
            }
        })->afterResponse();
    }
}
