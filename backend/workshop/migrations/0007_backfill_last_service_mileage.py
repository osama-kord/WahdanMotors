from django.db import migrations


def backfill(apps, schema_editor):
    """بنملا عداد آخر صيانة من آخر أمر شغل مقفول لكل عربية.

    العربية اللي مالهاش أمر شغل مقفول بنحط عدادها الحالي، عشان الاستحقاق
    بالكيلومترات يبدأ من نقطة معروفة ومحدش يبقى مستحق فجأة.
    """
    Vehicle = apps.get_model('workshop', 'Vehicle')
    WorkOrder = apps.get_model('workshop', 'WorkOrder')

    for vehicle in Vehicle.objects.all():
        last_order = (WorkOrder.objects
                      .filter(vehicle=vehicle, status__in=['done', 'delivered'],
                              mileage_in__isnull=False)
                      .order_by('-closed_at', '-opened_at')
                      .first())
        if last_order and last_order.mileage_in:
            vehicle.last_service_mileage = last_order.mileage_in
        elif vehicle.mileage is not None:
            vehicle.last_service_mileage = vehicle.mileage
        else:
            continue
        vehicle.save(update_fields=['last_service_mileage'])


def unbackfill(apps, schema_editor):
    Vehicle = apps.get_model('workshop', 'Vehicle')
    Vehicle.objects.update(last_service_mileage=None)


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0006_vehicle_last_service_mileage_and_more'),
    ]

    operations = [
        migrations.RunPython(backfill, unbackfill),
    ]
