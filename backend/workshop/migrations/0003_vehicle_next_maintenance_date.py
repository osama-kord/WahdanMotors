from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0002_invoice_public_token'),
    ]

    operations = [
        migrations.AddField(
            model_name='vehicle',
            name='next_maintenance_date',
            field=models.DateField(blank=True, null=True, verbose_name='موعد الصيانة القادمة'),
        ),
    ]
