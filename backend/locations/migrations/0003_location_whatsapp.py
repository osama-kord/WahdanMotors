from django.db import migrations, models


def move_contact_numbers(apps, schema_editor):
    """رقم التليفون والواتساب كانوا في محتوى الموقع. بنحطهم في الموقع النشط (اللي بيظهر للعميل)
    عشان اللي العميل شايفه النهارده ما يتغيرش: رقم محتوى الموقع كان له الأولوية."""
    Location = apps.get_model('locations', 'Location')
    SiteContent = apps.get_model('sitecontent', 'SiteContent')
    content = SiteContent.objects.first()
    location = Location.objects.filter(is_active=True).order_by('sort_order', '-created_at').first()
    if content is None or location is None:
        return
    if content.phone:
        location.phone = content.phone
    if content.whatsapp:
        location.whatsapp = content.whatsapp
    location.save(update_fields=['phone', 'whatsapp'])


class Migration(migrations.Migration):

    dependencies = [
        ('locations', '0002_location_phone_canonical'),
        ('sitecontent', '0002_sitecontent_is_published'),
    ]

    operations = [
        migrations.AddField(
            model_name='location',
            name='whatsapp',
            field=models.CharField(blank=True, max_length=20),
        ),
        migrations.RunPython(move_contact_numbers, migrations.RunPython.noop),
    ]
