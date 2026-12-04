from django.db import migrations

DEFAULTS = ['إيجار', 'كهرباء ومياه', 'رواتب وأجور', 'أدوات وعدد', 'مواصلات ونقل', 'نظافة وصيانة المكان',
            'دعاية وإعلان', 'مصروفات أخرى']


def seed(apps, schema_editor):
    Category = apps.get_model('workshop', 'ExpenseCategory')
    for name in DEFAULTS:
        Category.objects.get_or_create(name=name)
    # نثبّت تكلفة القطع المصروفة قبل كده بسعر التكلفة الحالي عشان التقارير ماتتغيرش بعد كده
    Usage = apps.get_model('workshop', 'PartUsage')
    for usage in Usage.objects.filter(unit_cost__isnull=True).select_related('part'):
        usage.unit_cost = usage.part.cost_price
        usage.save(update_fields=['unit_cost'])


class Migration(migrations.Migration):
    dependencies = [('workshop', '0018_accounting_purchases')]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
