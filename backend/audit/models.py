from django.conf import settings
from django.db import models


class AuditLog(models.Model):
    """سجل مراجعة: مين عمل إيه ومتى (مدفوعات، حالة أمر الشغل، المخزن)."""

    class Action(models.TextChoices):
        PAYMENT_CREATE = 'payment_create', 'تسجيل دفعة'
        WORK_ORDER_STATUS = 'work_order_status', 'تغيير حالة أمر شغل'
        STOCK_CHANGE = 'stock_change', 'تغيير في المخزن'
        DELETE = 'delete', 'حذف'
        PAYMENT_REVERSE = 'payment_reverse', 'عكس دفعة'
        BOOKING_STATUS = 'booking_status', 'تغيير حالة حجز'
        QUOTATION_CREATE = 'quotation_create', 'إنشاء مقايسة'
        QUOTATION_SEND = 'quotation_send', 'إرسال مقايسة'
        QUOTATION_DECISION = 'quotation_decision', 'قرار العميل على بند مقايسة'
        QUOTATION_REVISE = 'quotation_revise', 'نسخة جديدة من مقايسة'
        QUOTATION_APPLY = 'quotation_apply', 'تنفيذ بنود المقايسة على أمر شغل'
        INSPECTION_CREATE = 'inspection_create', 'بدء فحص'
        INSPECTION_COMPLETE = 'inspection_complete', 'إنهاء فحص'
        INSPECTION_REOPEN = 'inspection_reopen', 'إعادة فتح فحص'
        INSPECTION_SHARE = 'inspection_share', 'مشاركة تقرير فحص'
        INSPECTION_PHOTO = 'inspection_photo', 'صورة فحص'
        TECHNICIAN_SAVE = 'technician_save', 'إضافة أو تعديل فني'
        TASK_CREATE = 'task_create', 'إنشاء مهمة'
        TASK_ASSIGN = 'task_assign', 'إسناد مهمة'
        TASK_STATUS = 'task_status', 'تغيير حالة مهمة'
        QUALITY_REVIEW = 'quality_review', 'مراجعة جودة'
        EXPENSE_SAVE = 'expense_save', 'تسجيل أو تعديل مصروف'
        SUPPLIER_SAVE = 'supplier_save', 'إضافة أو تعديل مورد'
        PURCHASE_SAVE = 'purchase_save', 'فاتورة شراء'
        PURCHASE_RECEIVE = 'purchase_receive', 'استلام فاتورة شراء'
        SUPPLIER_PAYMENT = 'supplier_payment', 'دفعة لمورد'
        SUPPLIER_RETURN = 'supplier_return', 'مرتجع لمورد'
        WARRANTY_CREATE = 'warranty_create', 'بدء ضمان'
        WARRANTY_UPDATE = 'warranty_update', 'تعديل ضمان'
        WARRANTY_LINK = 'warranty_link', 'ربط شكوى بأمر شغل سابق'
        WARRANTY_CLAIM = 'warranty_claim', 'مطالبة ضمان'
        WARRANTY_DECISION = 'warranty_decision', 'قرار مطالبة ضمان'
        ADDON_TOGGLE = 'addon_toggle', 'تشغيل أو إيقاف إضافة'
        ACCOUNT_UPDATE = 'account_update', 'تغيير بيانات الدخول'
        RECOVERY_ISSUE = 'recovery_issue', 'إصدار كود استعادة'
        RECOVERY_RESET = 'recovery_reset', 'دخول بكود استعادة'
        RECOVERY_FAILED = 'recovery_failed', 'كود استعادة غلط'
        RECOVERY_LOCK = 'recovery_lock', 'قفل مؤقت بعد كود استعادة غلط'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True,
                             on_delete=models.SET_NULL, related_name='+')
    username = models.CharField(max_length=150, blank=True)
    action = models.CharField(max_length=30, choices=Action.choices)
    object_type = models.CharField(max_length=40)
    object_id = models.PositiveIntegerField(null=True, blank=True)
    object_label = models.CharField(max_length=200, blank=True)
    before = models.JSONField(null=True, blank=True)
    after = models.JSONField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self):
        return f'{self.created_at:%Y-%m-%d %H:%M} {self.username} {self.action}'
