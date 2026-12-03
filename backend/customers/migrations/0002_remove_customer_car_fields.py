from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('customers', '0001_initial'),
        ('workshop', '0004_customer_car_to_vehicle'),
    ]

    operations = [
        migrations.RemoveField(model_name='customer', name='car_type'),
        migrations.RemoveField(model_name='customer', name='car_model'),
        migrations.RemoveField(model_name='customer', name='plate_number'),
        migrations.RemoveField(model_name='customer', name='next_maintenance_date'),
    ]
