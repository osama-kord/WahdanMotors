"""حركات المخزن القديمة كانت أسبابها بتشاور على أرقام أوامر شغل قديمة (WO-0014 لحد
WO-0018) بعد ما الأوامر اترقّمت من جديد لـ WO-0001..WO-0006. الـmigration ده
بيخلي نص السبب يطابق أمر الشغل المربوط فعلاً، وبيشيل أي إشارة لأمر شغل مش موجود.
"""
import re

from django.db import migrations

OUT_PREFIX = 'صرف على أمر شغل'
IN_PREFIX = 'إرجاع من أمر شغل'
GENERIC = {'in': 'إضافة للمخزن', 'out': 'صرف من المخزن', 'adjust': 'تسوية جرد'}
WO_REF = re.compile(r'WO-\d+')


def fix_reasons(apps, schema_editor):
    StockMovement = apps.get_model('workshop', 'StockMovement')
    WorkOrder = apps.get_model('workshop', 'WorkOrder')
    existing = set(WorkOrder.objects.values_list('number', flat=True))

    for movement in StockMovement.objects.all().iterator():
        reason = (movement.reason or '').strip()
        new = reason

        if movement.work_order_id:
            number = WorkOrder.objects.filter(pk=movement.work_order_id).values_list('number', flat=True).first()
            if number:
                if movement.kind == 'out':
                    new = f'{OUT_PREFIX} {number}'
                elif movement.kind == 'in':
                    new = f'{IN_PREFIX} {number}'
        elif WO_REF.search(reason):
            # مفيش أمر شغل مربوط، فمينفعش نضمن إن الرقم اللي في النص موجود
            referenced = WO_REF.findall(reason)
            if any(number not in existing for number in referenced):
                new = GENERIC.get(movement.kind, '')

        if new != reason:
            movement.reason = new
            movement.save(update_fields=['reason'])


def noop(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0004_customer_car_to_vehicle'),
    ]

    operations = [
        migrations.RunPython(fix_reasons, noop),
    ]
