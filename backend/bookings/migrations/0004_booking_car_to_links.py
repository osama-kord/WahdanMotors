"""يربط كل حجز بعميل وعربية حقيقيين، وبعدها يشيل نسخة العربية النصية من الحجز."""
from django.db import migrations


def forwards(apps, schema_editor):
    Customer = apps.get_model('customers', 'Customer')
    Vehicle = apps.get_model('workshop', 'Vehicle')
    Booking = apps.get_model('bookings', 'Booking')

    for b in Booking.objects.all():
        customer = Customer.objects.filter(pk=b.customer_id).first() if b.customer_id else None
        if customer is None:
            customer = Customer.objects.filter(phone=b.phone).first()
        if customer is None:
            customer = Customer.objects.create(name=b.customer_name, phone=b.phone)

        vehicle = Vehicle.objects.filter(pk=b.vehicle_id).first() if b.vehicle_id else None
        if vehicle is None:
            plate = (b.plate_number or '').strip()
            car_type = (b.car_type or '').strip()
            car_model = (b.car_model or '').strip()
            if plate:
                vehicle = Vehicle.objects.filter(customer_id=customer.id, plate_number=plate).first()
            if vehicle is None and car_type and car_model:
                vehicle = Vehicle.objects.filter(
                    customer_id=customer.id, make__iexact=car_type, model__iexact=car_model,
                ).first()
            if vehicle is None and (car_type or car_model or plate):
                vehicle = Vehicle.objects.create(
                    customer_id=customer.id, make=car_type or '—', model=car_model or '—', plate_number=plate,
                )

        Booking.objects.filter(pk=b.pk).update(
            customer_id=customer.id,
            vehicle_id=vehicle.id if vehicle else None,
        )


def backwards(apps, schema_editor):
    Booking = apps.get_model('bookings', 'Booking')
    for b in Booking.objects.select_related('vehicle').all():
        v = b.vehicle
        if v is None:
            continue
        b.car_type = v.make
        b.car_model = v.model
        b.plate_number = v.plate_number
        b.save(update_fields=['car_type', 'car_model', 'plate_number'])


class Migration(migrations.Migration):

    dependencies = [
        ('bookings', '0003_booking_vehicle'),
        ('customers', '0002_remove_customer_car_fields'),
        ('workshop', '0004_customer_car_to_vehicle'),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
        migrations.RemoveField(model_name='booking', name='car_type'),
        migrations.RemoveField(model_name='booking', name='car_model'),
        migrations.RemoveField(model_name='booking', name='plate_number'),
    ]
