<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AuditLog extends Model
{
    public const UPDATED_AT = null;

    /** نفس قيم Action في نسخة Django مع العنوان العربي. */
    public const ACTIONS = [
        'payment_create' => 'تسجيل دفعة',
        'work_order_status' => 'تغيير حالة أمر شغل',
        'stock_change' => 'تغيير في المخزن',
        'delete' => 'حذف',
        'payment_reverse' => 'عكس دفعة',
        'booking_status' => 'تغيير حالة حجز',
        'quotation_create' => 'إنشاء مقايسة',
        'quotation_send' => 'إرسال مقايسة',
        'quotation_decision' => 'قرار العميل على بند مقايسة',
        'quotation_revise' => 'نسخة جديدة من مقايسة',
        'quotation_apply' => 'تنفيذ بنود المقايسة على أمر شغل',
        'inspection_create' => 'بدء فحص',
        'inspection_complete' => 'إنهاء فحص',
        'inspection_reopen' => 'إعادة فتح فحص',
        'inspection_share' => 'مشاركة تقرير فحص',
        'inspection_photo' => 'صورة فحص',
        'technician_save' => 'إضافة أو تعديل فني',
        'task_create' => 'إنشاء مهمة',
        'task_assign' => 'إسناد مهمة',
        'task_status' => 'تغيير حالة مهمة',
        'quality_review' => 'مراجعة جودة',
        'expense_save' => 'تسجيل أو تعديل مصروف',
        'supplier_save' => 'إضافة أو تعديل مورد',
        'purchase_save' => 'فاتورة شراء',
        'purchase_receive' => 'استلام فاتورة شراء',
        'supplier_payment' => 'دفعة لمورد',
        'supplier_return' => 'مرتجع لمورد',
        'warranty_create' => 'بدء ضمان',
        'warranty_update' => 'تعديل ضمان',
        'warranty_link' => 'ربط شكوى بأمر شغل سابق',
        'warranty_claim' => 'مطالبة ضمان',
        'warranty_decision' => 'قرار مطالبة ضمان',
        'addon_toggle' => 'تشغيل أو إيقاف إضافة',
        'account_update' => 'تغيير بيانات الدخول',
        'recovery_issue' => 'إصدار كود استعادة',
        'recovery_reset' => 'دخول بكود استعادة',
        'email_reset' => 'تغيير كلمة المرور بكود الإيميل',
        'recovery_failed' => 'كود استعادة غلط',
        'recovery_lock' => 'قفل مؤقت بعد كود استعادة غلط',
        // الشغل اليومي
        'booking_create' => 'حجز جديد',
        'work_order_create' => 'فتح أمر شغل',
        'work_order_edit' => 'تعديل أمر شغل',
        'work_order_item' => 'إضافة بند لأمر شغل',
        'work_order_photo' => 'صورة أمر شغل',
        'invoice_create' => 'إنشاء فاتورة',
        'invoice_status' => 'تغيير حالة فاتورة',
        'invoice_edit' => 'تعديل فاتورة',
        // البيانات الأساسية والموقع
        'customer_save' => 'إضافة أو تعديل عميل',
        'vehicle_save' => 'إضافة أو تعديل عربية',
        'part_save' => 'إضافة أو تعديل قطعة غيار',
        'service_save' => 'إضافة أو تعديل خدمة أو سعر',
        'site_update' => 'تعديل في الموقع',
        'settings_update' => 'تعديل الإعدادات',
        // الدخول والنظام
        'user_create' => 'إضافة مستخدم',
        'user_update' => 'تعديل مستخدم أو صلاحياته',
        'user_delete' => 'حذف مستخدم',
        'login' => 'تسجيل دخول',
        'backup_download' => 'تنزيل نسخة احتياطية',
        'system_migrate' => 'تحديث قاعدة البيانات',
    ];

    protected $fillable = [
        'user_id', 'username', 'action', 'object_type', 'object_id',
        'object_label', 'before', 'after',
    ];

    protected $casts = [
        'before' => 'array',
        'after' => 'array',
        'object_id' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (AuditLog $log) {
            if ($log->created_at === null) {
                $log->created_at = now();
            }
        });
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
