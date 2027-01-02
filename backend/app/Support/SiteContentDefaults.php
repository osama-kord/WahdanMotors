<?php

namespace App\Support;

/**
 * النص الافتراضي للموقع (نفس defaults.py في نسخة Django).
 * صاحب الورشة بيعدّله كله من لوحة التحكم.
 */
class SiteContentDefaults
{
    public const HERO = [
        'hero_badge_ar' => 'مركز صيانة سيارات',
        'hero_badge_en' => 'Car repair workshop',
        'hero_title_ar' => 'سيارتك تستاهل',
        'hero_title_en' => 'Your car deserves',
        'hero_highlight_ar' => 'أفضل رعاية',
        'hero_highlight_en' => 'the best care',
        'hero_subtitle_ar' => 'احجز ميعاد الصيانة أونلاين في دقائق، وهنأكدلك الميعاد في أقرب وقت.',
        'hero_subtitle_en' => 'Book your service online in minutes and we will confirm your appointment soon.',
    ];

    public const TRUST_ITEMS = [
        ['ar' => 'حجز أونلاين سهل', 'en' => 'Easy online booking'],
        ['ar' => 'تأكيد الميعاد بالتليفون', 'en' => 'Appointment confirmed by phone'],
        ['ar' => 'متابعة مواعيد الصيانة', 'en' => 'Service reminders'],
    ];

    public const STRIP_ITEMS = [
        ['ar' => 'احجز أونلاين على مدار الساعة', 'en' => 'Book online any time'],
        ['ar' => 'هنأكدلك الميعاد على التليفون', 'en' => 'We confirm your slot by phone'],
        ['ar' => 'هنفكرك بميعاد صيانتك الجاية', 'en' => 'We remind you of your next service'],
    ];

    public const WHY_CARDS = [
        ['title_ar' => 'حجز سهل', 'title_en' => 'Easy booking',
            'desc_ar' => 'اختار الخدمة والميعاد من الموبايل في دقائق.',
            'desc_en' => 'Pick a service and a time from your phone in minutes.'],
        ['title_ar' => 'فحص قبل الشغل', 'title_en' => 'Check first',
            'desc_ar' => 'بنفحص العربية الأول ونقولك المطلوب.',
            'desc_en' => 'We inspect the car first and tell you what is needed.'],
        ['title_ar' => 'متابعة بعد الخدمة', 'title_en' => 'Follow-up',
            'desc_ar' => 'بنفكرك بمواعيد الصيانة الدورية وبنرد على أي استفسار.',
            'desc_en' => 'We remind you of periodic service and answer any question.'],
        ['title_ar' => 'تكلفة واضحة', 'title_en' => 'Clear cost',
            'desc_ar' => 'بنقولك التكلفة قبل ما نبدأ الشغل.',
            'desc_en' => 'We tell you the cost before we start.'],
    ];

    public const STEPS = [
        ['ar' => 'احجز أونلاين أو اتصل بينا', 'en' => 'Book online or call us'],
        ['ar' => 'وصّل سيارتك للمركز', 'en' => 'Bring your car in'],
        ['ar' => 'فريقنا يفحص ويصلح', 'en' => 'Our team inspects and fixes'],
        ['ar' => 'استلم سيارتك وانت مبسوط', 'en' => 'Pick up your car'],
    ];

    public const SPOTLIGHT = [
        'spotlight_title_ar' => 'فحص واضح قبل أي شغل',
        'spotlight_title_en' => 'A clear check before any work',
        'spotlight_text_ar' => 'بنفحص العربية الأول ونقولك المطلوب والتكلفة، وبعدها تقرر.',
        'spotlight_text_en' => 'We inspect the car first and tell you what is needed and what it costs. Then you decide.',
    ];

    public const SPOTLIGHT_BULLETS = [
        ['ar' => 'بنقولك المطلوب قبل ما نبدأ', 'en' => 'We tell you what is needed before we start'],
        ['ar' => 'بتعرف حالة عربيتك من الاستلام للتسليم', 'en' => 'You know where your car stands from drop-off to pick-up'],
        ['ar' => 'بنفكرك بميعاد الصيانة الجاية', 'en' => 'We remind you of your next service'],
    ];

    public const FOOTER = [
        'footer_text_ar' => 'مركز صيانة سيارات. احجز ميعادك أونلاين أو كلمنا.',
        'footer_text_en' => 'Car repair workshop. Book online or give us a call.',
    ];

    public const OILS_TEXT = [
        'oils_title_ar' => 'الزيوت والسوائل اللي بنستخدمها',
        'oils_title_en' => 'Oils and fluids we use',
        'oils_text_ar' => 'كلها موجودة على الرف عندنا في المركز، وبنختار منها اللي يناسب عربيتك.',
        'oils_text_en' => 'All on the shelf at our center. We pick the one that suits your car.',
    ];

    /** image: اسم صورة جاهزة في الواجهة (components/oilPhotos.js) أو لينك صورة مرفوعة */
    public const OILS = [
        ['image' => 'stark', 'name' => 'Stark / Stark Max', 'specs' => '20W-50', 'type_ar' => 'زيت موتور', 'type_en' => 'Engine oil'],
        ['image' => 'xteer-atf', 'name' => 'Hyundai XTeer ATF', 'specs' => 'SP4 HP', 'type_ar' => 'زيت فتيس أوتوماتيك', 'type_en' => 'Automatic transmission fluid'],
        ['image' => 'xteer-g500', 'name' => 'Hyundai XTeer G500', 'specs' => '20W-50', 'type_ar' => 'زيت موتور', 'type_en' => 'Engine oil'],
        ['image' => 'shell-helix', 'name' => 'Shell Helix', 'specs' => 'HX3 · HX5 · HX5 Plus · Ultra', 'type_ar' => 'زيت موتور', 'type_en' => 'Engine oil'],
        ['image' => 'mixed-oils-coolant', 'name' => 'Total · Mobil · Nile', 'specs' => 'Quartz 3000 · Super XHP · Mobil 1', 'type_ar' => 'زيوت موتور ومياه تبريد', 'type_en' => 'Engine oils and coolant'],
    ];

    public const CARS_TEXT = [
        'cars_title_ar' => 'العربيات اللي بنشتغل عليها',
        'cars_title_en' => 'Cars we work on',
        'cars_text_ar' => 'موديلات 2006 وأحدث',
        'cars_text_en' => '2006 models and newer',
    ];

    /** makes: الماركات، بينها فاصلة */
    public const CARS = [
        ['name_ar' => 'صيني', 'name_en' => 'Chinese',
            'makes_ar' => 'شيري، إم جي، بي واي دي، جيلي، شانجان، هافال، جيتور، بايك، جاك، بريليانس',
            'makes_en' => 'Chery, MG, BYD, Geely, Changan, Haval, Jetour, BAIC, JAC, Brilliance',
            'work_ar' => 'كل أنواع العربيات الملاكي، بنزين وكهرباء.',
            'work_en' => 'All passenger cars, petrol and electric.'],
        ['name_ar' => 'كوري', 'name_en' => 'Korean',
            'makes_ar' => 'هيونداي، كيا، دايو، سانج يونج',
            'makes_en' => 'Hyundai, Kia, Daewoo, SsangYong',
            'work_ar' => 'صيانة وعفشة وكل الشغل اللي العربية محتاجاه.',
            'work_en' => 'Servicing, suspension and all the work your car needs.'],
        ['name_ar' => 'ياباني', 'name_en' => 'Japanese',
            'makes_ar' => 'تويوتا، نيسان، ميتسوبيشي، هوندا، مازدا، سوزوكي، سوبارو',
            'makes_en' => 'Toyota, Nissan, Mitsubishi, Honda, Mazda, Suzuki, Subaru',
            'work_ar' => 'صيانة وعفشة وكل الشغل اللي العربية محتاجاه.',
            'work_en' => 'Servicing, suspension and all the work your car needs.'],
        ['name_ar' => 'ألماني', 'name_en' => 'German',
            'makes_ar' => 'مرسيدس، بي إم دبليو، أودي، فولكس فاجن، أوبل',
            'makes_en' => 'Mercedes-Benz, BMW, Audi, Volkswagen, Opel',
            'work_ar' => 'صيانة بس.',
            'work_en' => 'Servicing only.'],
    ];

    public static function attributes(): array
    {
        return array_merge(self::HERO, self::SPOTLIGHT, self::FOOTER, self::OILS_TEXT, self::CARS_TEXT, [
            'cars' => self::CARS,
            'oils' => self::OILS,
            'trust_items' => self::TRUST_ITEMS,
            'strip_items' => self::STRIP_ITEMS,
            'why_cards' => self::WHY_CARDS,
            'steps' => self::STEPS,
            'spotlight_bullets' => self::SPOTLIGHT_BULLETS,
            // الأرقام والآراء والماركات والأسئلة لازم تكون من المركز نفسه، فبتبدأ فاضية
            'stats' => [],
            'testimonials' => [],
            'brands' => [],
            'faqs' => [],
        ]);
    }
}
