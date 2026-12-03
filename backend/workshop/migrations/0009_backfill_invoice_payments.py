from decimal import Decimal

from django.db import migrations


def backfill(apps, schema_editor):
    """الدفعات بقت هي مصدر المدفوع، فبنحوّل أي مبلغ مدفوع قديم لدفعة مسجلة.

    من غير كده الفواتير القديمة كانت هتبان مدفوعة من غير أي دفعة مسجلة.
    """
    Invoice = apps.get_model('workshop', 'Invoice')
    InvoicePayment = apps.get_model('workshop', 'InvoicePayment')

    for invoice in Invoice.objects.all():
        paid = invoice.amount_paid or Decimal('0')
        if paid <= 0:
            continue
        if InvoicePayment.objects.filter(invoice=invoice).exists():
            continue
        InvoicePayment.objects.create(
            invoice=invoice,
            amount=paid,
            paid_at=invoice.created_at,
            note='رصيد مدفوع سابق',
        )


def unbackfill(apps, schema_editor):
    InvoicePayment = apps.get_model('workshop', 'InvoicePayment')
    InvoicePayment.objects.filter(note='رصيد مدفوع سابق').delete()


class Migration(migrations.Migration):

    dependencies = [
        ('workshop', '0008_partusage_returned_at_invoicepayment'),
    ]

    operations = [
        migrations.RunPython(backfill, unbackfill),
    ]
