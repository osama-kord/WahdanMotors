from django.db import migrations

from common.phones import normalize_phone, phone_kind


def normalize_location_phones(apps, schema_editor):
    Location = apps.get_model('locations', 'Location')
    for location in Location.objects.all():
        if not location.phone:
            continue
        canonical = normalize_phone(location.phone)
        if canonical and phone_kind(canonical) and location.phone != canonical:
            location.phone = canonical
            location.save(update_fields=['phone'])


class Migration(migrations.Migration):

    dependencies = [
        ('locations', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(normalize_location_phones, migrations.RunPython.noop),
    ]
