from django.db import migrations


def forwards(apps, schema_editor):
    """كل اسم فني مكتوب نص على أمر شغل بيتحول لسجل فني، والنص القديم يفضل زي ما هو."""
    Technician = apps.get_model('workshop', 'Technician')
    WorkOrder = apps.get_model('workshop', 'WorkOrder')
    for wo in WorkOrder.objects.exclude(technician='').filter(technician_ref__isnull=True):
        name = wo.technician.strip()
        if not name:
            continue
        tech, _ = Technician.objects.get_or_create(name=name)
        wo.technician_ref = tech
        wo.save(update_fields=['technician_ref'])


class Migration(migrations.Migration):
    dependencies = [('workshop', '0016_technicians_tasks_quality')]
    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
