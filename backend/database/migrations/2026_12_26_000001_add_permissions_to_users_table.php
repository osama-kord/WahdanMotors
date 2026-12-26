<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * صلاحيات المستخدمين، وإيقاف الحساب، وصاحب الموقع (أول مدير).
 * وبيخرّج كل الأجهزة مرة واحدة: الجلسات القديمة مش مربوطة بكلمة المرور، فمكنتش هتقفل لو اتغيرت.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->json('permissions')->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_owner')->default(false);
        });
        $owner = DB::table('users')->where('role', 'admin')->min('id');
        if ($owner !== null) {
            DB::table('users')->where('id', $owner)->update(['is_owner' => true]);
        }

        if (config('session.driver') === 'file') {
            foreach (glob(config('session.files').'/*') ?: [] as $file) {
                if (is_file($file)) {
                    @unlink($file);
                }
            }
        }
        DB::table('sessions')->delete();
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['permissions', 'is_active', 'is_owner']);
        });
    }
};
