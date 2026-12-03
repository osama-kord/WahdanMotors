"""ينقل بيانات العربية النصية من العميل لصفوف سيارات حقيقية بدون تكرار."""
from django.db import migrations


def forwards(apps, schema_editor):
    Customer = apps.get_model('customers', 'Customer')
    Vehicle = apps.get_model('workshop', 'Vehicle')

    for c in Customer.objects.all():
        make = (c.car_type or '').strip()
        car_model = (c.car_model or '').strip()
        plate = (c.plate_number or '').strip()
        if not (make or car_model or plate):
            continue

        vehicle = None
        if plate:
            vehicle = Vehicle.objects.filter(customer_id=c.id, plate_number=plate).first()
        if vehicle is None and make and car_model:
            vehicle = Vehicle.objects.filter(
                customer_id=c.id, make__iexact=make, model__iexact=car_model,
            ).first()
        if vehicle is None:
            vehicle = Vehicle.objects.create(
                customer_id=c.id, make=make or '—', model=car_model or '—', plate_number=plate,
            )

        if c.next_maintenance_date and not vehicle.next_maintenance_date:
            vehicle.next_maintenance_date = c.next_maintenance_date
            vehicle.save(update_fields=['next_maintenance_date'])


def backwards(apps, schema_editor):
    """رجوع تقريبي: يكتب أول عربية للعميل في الحقول النصية تاني."""
    Customer = apps.get_model('customers', 'Customer')
    Vehicle = apps.get_model('workshop', 'Vehicle')
    for c in Customer.objects.all():
        v = Vehicle.objects.filter(customer_id=c.id).order_by('id').first()
        if not v:
            continue
        c.car_type = v.make
        c.car_model = v.model
        c.plate_number = v.plate_number
        c.next_maintenance_date = v.next_maintenance_date
        c.save(update_fields=['car_type', 'car_model', 'plate_number', 'next_maintenance_date'])


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0003_vehicle_next_maintenance_date'),
        ('customers', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(forwards, backwards),
    ]
