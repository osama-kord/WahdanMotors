from django.db import migrations

from common.phones import normalize_phone, phone_kind


def normalize_booking_phones(apps, schema_editor):
    Booking = apps.get_model('bookings', 'Booking')
    for booking in Booking.objects.all():
        canonical = normalize_phone(booking.phone)
        if canonical and phone_kind(canonical) and booking.phone != canonical:
            booking.phone = canonical
            booking.save(update_fields=['phone'])


class Migration(migrations.Migration):

    dependencies = [
        ('bookings', '0005_booking_source_booking_utm_campaign_and_more'),
    ]

    operations = [
        migrations.RunPython(normalize_booking_phones, migrations.RunPython.noop),
    ]
