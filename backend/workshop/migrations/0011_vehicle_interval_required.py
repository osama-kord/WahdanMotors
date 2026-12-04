from django.db import migrations, models


def copy_workshop_interval_to_vehicles(apps, schema_editor):
    """كل عربية ملهاش فاصل خاص تاخد فاصل الورشة الحالي، فمفيش عربية يتغير موعدها."""
    Vehicle = apps.get_model('workshop', 'Vehicle')
    WorkshopSettings = apps.get_model('workshop', 'WorkshopSettings')
    settings_row = WorkshopSettings.objects.first()
    months = (settings_row.service_interval_months if settings_row else None) or 6
    km = (settings_row.service_interval_km if settings_row else None) or 10000
    Vehicle.objects.filter(service_interval_months__isnull=True).update(service_interval_months=months)
    Vehicle.objects.filter(service_interval_km__isnull=True).update(service_interval_km=km)


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0010_vehicle_service_interval'),
    ]

    operations = [
        migrations.RunPython(copy_workshop_interval_to_vehicles, migrations.RunPython.noop),
        migrations.AlterField(
            model_name='vehicle',
            name='service_interval_km',
            field=models.PositiveIntegerField(default=10000, verbose_name='فاصل صيانة العربية (كم)'),
        ),
        migrations.AlterField(
            model_name='vehicle',
            name='service_interval_months',
            field=models.PositiveIntegerField(default=6, verbose_name='فاصل صيانة العربية (شهور)'),
        ),
        migrations.RemoveField(
            model_name='workshopsettings',
            name='service_interval_km',
        ),
        migrations.RemoveField(
            model_name='workshopsettings',
            name='service_interval_months',
        ),
    ]
