from django.db import migrations, models

from common.phones import normalize_phone, phone_kind


def normalize_customer_phones(apps, schema_editor):
    """كل رقم نقدر نطبّعه بنخزنه +20XXXXXXXXXX، واللي مش قادرين نعلّمه للمراجعة."""
    Customer = apps.get_model('customers', 'Customer')
    for customer in Customer.objects.all():
        canonical = normalize_phone(customer.phone)
        if canonical and phone_kind(canonical):
            if customer.phone != canonical:
                customer.phone = canonical
                customer.save(update_fields=['phone'])
        elif not customer.phone_needs_review:
            customer.phone_needs_review = True
            customer.save(update_fields=['phone_needs_review'])


class Migration(migrations.Migration):

    dependencies = [
        ('customers', '0003_customer_is_favorite'),
    ]

    operations = [
        migrations.AddField(
            model_name='customer',
            name='phone_needs_review',
            field=models.BooleanField(default=False),
        ),
        migrations.RunPython(normalize_customer_phones, migrations.RunPython.noop),
    ]
