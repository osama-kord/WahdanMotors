from django.db import migrations, models


def fill_tokens(apps, schema_editor):
    import uuid
    Invoice = apps.get_model('workshop', 'Invoice')
    for inv in Invoice.objects.all():
        if not inv.public_token:
            inv.public_token = uuid.uuid4().hex
            inv.save(update_fields=['public_token'])


class Migration(migrations.Migration):
    dependencies = [('workshop', '0001_initial')]

    operations = [
        migrations.AddField(
            model_name='invoice',
            name='public_token',
            field=models.CharField(blank=True, default='', max_length=32, verbose_name='لينك عام للعميل'),
        ),
        migrations.RunPython(fill_tokens, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='invoice',
            name='public_token',
            field=models.CharField(blank=True, max_length=32, unique=True, verbose_name='لينك عام للعميل'),
        ),
    ]
