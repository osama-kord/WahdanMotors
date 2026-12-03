from django.db import migrations


def move_favorites_to_customers(apps, schema_editor):
    """المفضلة بقت نجمة على العميل: بننقل كل مفضل لعميل حقيقي، ونعلّمه مفضل.

    لو فيه عميل بنفس الموبايل، بنعلّمه بس. لو مفيش، بنعمل عميل جديد.
    وبيانات العربية بتتحول لسجل سيارة حقيقي بدل النص المكرر.
    """
    Favorite = apps.get_model('favorites', 'Favorite')
    Customer = apps.get_model('customers', 'Customer')
    Vehicle = apps.get_model('workshop', 'Vehicle')

    for fav in Favorite.objects.all():
        phone = (fav.phone or '').strip()
        name = (fav.name or '').strip() or 'عميل'
        customer = Customer.objects.filter(phone=phone).first() if phone else None
        if customer is None:
            customer = Customer.objects.create(
                name=name, phone=phone, notes=fav.notes or '', is_favorite=True,
            )
        elif not customer.is_favorite:
            customer.is_favorite = True
            customer.save(update_fields=['is_favorite'])

        make = (fav.car_type or '').strip()
        model = (fav.car_model or '').strip()
        plate = (fav.plate_number or '').strip()
        if make or model or plate:
            existing = Vehicle.objects.filter(customer=customer)
            existing = (existing.filter(plate_number=plate) if plate
                        else existing.filter(make__iexact=make, model__iexact=model))
            if not existing.exists():
                Vehicle.objects.create(
                    customer=customer, make=make or '—', model=model or '—', plate_number=plate,
                )


class Migration(migrations.Migration):

    dependencies = [
        ('favorites', '0001_initial'),
        ('customers', '0003_customer_is_favorite'),
        ('workshop', '0004_customer_car_to_vehicle'),
    ]

    operations = [
        migrations.RunPython(move_favorites_to_customers, migrations.RunPython.noop),
        migrations.DeleteModel(
            name='Favorite',
        ),
    ]
