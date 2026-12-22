<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * آراء حقيقية من تقييمات جوجل وتعليق على فيسبوك، ولينك تقييمات المركز.
 * بتتحط بس لو الخانة فاضية، وبعدها صاحب المركز يعدّلها من لوحة التحكم.
 * العربي هو كلام العملاء بالحرف زي ما كتبوه، فمبيتصححش.
 */
return new class extends Migration
{
    private const REVIEWS_URL = 'https://maps.app.goo.gl/GrxwkzB1ZEZvRGYf7';

    public function up(): void
    {
        foreach (DB::table('site_contents')->get(['id', 'testimonials', 'reviews_url']) as $row) {
            $values = [];
            if (empty(json_decode((string) $row->testimonials, true))) {
                $values['testimonials'] = json_encode($this->reviews(), JSON_UNESCAPED_UNICODE);
            }
            if (trim((string) $row->reviews_url) === '') {
                $values['reviews_url'] = self::REVIEWS_URL;
            }
            if ($values) {
                DB::table('site_contents')->where('id', $row->id)->update($values);
            }
        }
    }

    public function down(): void
    {
        // بيانات ممكن صاحب المركز يكون عدّلها، فمبتتمسحش
    }

    private function reviews(): array
    {
        $en = ' (Translated by Google)';
        $rows = [
            ['mostafa shehata', '5',
                "الف شكر وهدان موتورز\nفحص محترف من الالف للياء اذا عايز تشتري مستعمل أفحص عندهم وأطمئن",
                'A thousand thanks to Wahdan Motors. Professional inspection from A to Z. If you want to buy a used car, have it inspected by them and rest assured.'.$en],
            ['Dina M Elsokary', '',
                'عن تجربه بيعمل فحص كامل وناس محترمه جدا وبيقولك كل حاجه في العربيه',
                'From experience, they do a full inspection, they are very respectful people, and they tell you everything about the car. (Translated)'],
            ['Mustafa Nassar', '5',
                'مكان محترم ومهندس محترم بيتعامل بما يرضي الله ومبيعديش اي حاجه ف العربيه نهائى',
                "A respectable place and a respectable engineer who deals with things in a way that pleases God and doesn't overlook anything in the car at all.".$en],
            ['Mootaz Nader', '5',
                'ممتاز جدا بصراحه وعنده ضمير واتقان في الفحص ومعامله محترمه و كويسه جدا بجد شكرا وهدان موتورز',
                "Honestly, it's excellent. He's conscientious, thorough in his inspections, and his service is very respectful and good. Thank you, Wahdan Motors.".$en],
            ['Ahmed Nology', '5',
                'ممتاز جدا واحترافيه فالفحص والصيانه',
                'Excellent and highly professional in inspection and maintenance.'.$en],
            ['Ahmed Khliefa', '5',
                'ثقة و احتراف مشاء الله',
                'Confidence and professionalism, God bless them'.$en],
            ['Mohamed Samy', '5', 'Original spare parts', 'Original spare parts'],
        ];

        return array_map(fn (array $r): array => [
            'name' => $r[0], 'car' => '', 'rating' => $r[1], 'text_ar' => $r[2], 'text_en' => $r[3],
        ], $rows);
    }
};
