<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // الحجز اللي جه من «احجز العرض»: رقم العرض + نسخة من اسمه وسعره وقت الحجز
        // (لو العرض اتعدّل أو اتمسح بعدين، الحجز يفضل عارف العميل حجز على إيه وبكام)
        Schema::table('bookings', function (Blueprint $table) {
            $table->unsignedBigInteger('offer_id')->nullable()->index();
            $table->string('offer_title', 150)->default('');
            $table->decimal('offer_price', 10, 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropIndex(['offer_id']);
            $table->dropColumn(['offer_id', 'offer_title', 'offer_price']);
        });
    }
};
