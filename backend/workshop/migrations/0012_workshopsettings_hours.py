from django.db import migrations, models


def build_hours(apps, schema_editor):
    """مواعيد كل يوم بتتنقل من محتوى الموقع (اللي العميل شايفه النهارده) لإعدادات الورشة."""
    WorkshopSettings = apps.get_model('workshop', 'WorkshopSettings')
    SiteContent = apps.get_model('sitecontent', 'SiteContent')
    row = WorkshopSettings.objects.filter(pk=1).first()
    if row is None:
        return
    content = SiteContent.objects.first()
    shown = {r.get('day'): r for r in (content.hours if content and isinstance(content.hours, list) else [])
             if isinstance(r, dict)}
    if all(d in shown for d in range(7)):
        row.hours = [{'day': d, 'closed': bool(shown[d].get('closed')),
                      'open': str(shown[d].get('open') or '09:00')[:5],
                      'close': str(shown[d].get('close') or '18:00')[:5]} for d in range(7)]
    else:
        days = {int(d) for d in (row.working_days or '').split(',') if d.strip().isdigit()}
        row.hours = [{'day': d, 'closed': d not in days, 'open': str(row.open_time)[:5],
                      'close': str(row.close_time)[:5]} for d in range(7)]
    row.save(update_fields=['hours'])


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0011_vehicle_interval_required'),
        ('sitecontent', '0002_sitecontent_is_published'),
    ]

    operations = [
        migrations.AddField(
            model_name='workshopsettings',
            name='hours',
            field=models.JSONField(blank=True, default=list, verbose_name='مواعيد العمل لكل يوم'),
        ),
        migrations.RunPython(build_hours, migrations.RunPython.noop),
    ]
