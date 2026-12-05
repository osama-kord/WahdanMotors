import re
from django.db import transaction
from datetime import date, datetime
from decimal import Decimal, InvalidOperation

from django.db.models import F, ProtectedError, Q
from django.shortcuts import get_object_or_404
from rest_framework.exceptions import ValidationError
from rest_framework import generics, status, views
from rest_framework.response import Response

from bookings.models import Booking
from audit import logger as audit
from audit.mixins import AuditDeleteMixin
from audit.models import AuditLog
from common.i18n import tr
from common.permissions import IsAdminUser, IsStaffUser

from .availability import slots_for
from .addons import enabled as enabled_addon
from .models import (Invoice, InvoiceLine, InvoicePayment, Part, PartUsage, StockMovement,
                     Vehicle, WorkOrder, WorkOrderItem, WorkshopSettings, PayMethod)
from .serializers import (InvoiceLineSerializer, InvoiceSerializer, PartSerializer,
                          PartUsageSerializer, StockMovementSerializer, VehicleSerializer,
                          WorkOrderItemSerializer, WorkOrderSerializer)


class AvailabilityView(views.APIView):
    """المواعيد المتاحة في يوم معين — متاح للجميع (نموذج الحجز)."""
    permission_classes = []

    def get(self, request):
        raw = request.query_params.get('date')
        try:
            day = date.fromisoformat(raw)
        except (TypeError, ValueError):
            return Response({'detail': tr(request, 'تاريخ غير صحيح', 'Invalid date')},
                            status=status.HTTP_400_BAD_REQUEST)
        s = WorkshopSettings.get_solo()
        span = s.hours_for(day.weekday())
        row = s.get_hours()[day.weekday()]
        return Response({
            'date': day.isoformat(),
            'open_time': row['open'],
            'close_time': row['close'],
            'is_working_day': span is not None,
            'slots': slots_for(day, s),
        })


class VehicleListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = VehicleSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Vehicle.objects.select_related('customer').prefetch_related('work_orders')
        customer = self.request.query_params.get('customer')
        if customer:
            qs = qs.filter(customer_id=customer)
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(make__icontains=search) | Q(model__icontains=search) |
                           Q(plate_number__icontains=search) | Q(customer__name__icontains=search))
        return qs


class VehicleDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = VehicleSerializer
    queryset = Vehicle.objects.select_related('customer')

    def destroy(self, request, *args, **kwargs):
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'detail': tr(request,
                                          'مش ممكن نحذف العربية لأن عليها أوامر شغل مسجلة.',
                                          'This vehicle has work orders on record, so it cannot be '
                                          'deleted.')},
                            status=status.HTTP_400_BAD_REQUEST)


class VehicleHistoryView(views.APIView):
    """سجل الصيانة الكامل للسيارة: أوامر الشغل + الفواتير."""
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        vehicle = get_object_or_404(Vehicle.objects.select_related('customer'), pk=pk)
        orders = vehicle.work_orders.all().prefetch_related('items', 'part_usages', 'quotations__lines', 'inspections__items', 'tasks', 'quality_reviews', 'warranty_claims')
        invoices = vehicle.invoices.all()
        return Response({
            'vehicle': VehicleSerializer(vehicle).data,
            'work_orders': WorkOrderSerializer(orders, many=True).data,
            'invoices': InvoiceSerializer(invoices, many=True).data,
            'total_spent': sum((i.total for i in invoices if i.status not in (Invoice.Status.VOID, Invoice.Status.DRAFT)), Decimal('0')),
        })


class CustomerHistoryView(views.APIView):
    """سجل العميل الكامل: عربياته، وكل عربية بسجلها، والإجماليات."""
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        from customers.models import Customer
        from customers.serializers import CustomerSerializer

        customer = get_object_or_404(Customer, pk=pk)
        vehicles = (Vehicle.objects.filter(customer=customer)
                    .prefetch_related('work_orders__items', 'work_orders__part_usages', 'invoices__lines'))
        blocks = []
        total_spent = Decimal('0')
        open_orders = 0
        unpaid = Decimal('0')
        for v in vehicles:
            orders = list(v.work_orders.all())
            invoices = list(v.invoices.all())
            spent = sum((i.total for i in invoices if i.status not in (Invoice.Status.VOID, Invoice.Status.DRAFT)), Decimal('0'))
            total_spent += spent
            open_orders += sum(1 for o in orders
                               if o.status not in (WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED))
            unpaid += sum((i.balance for i in invoices
                           if i.status not in (Invoice.Status.PAID, Invoice.Status.VOID, Invoice.Status.DRAFT)), Decimal('0'))
            blocks.append({
                'vehicle': VehicleSerializer(v).data,
                'work_orders': WorkOrderSerializer(orders, many=True).data,
                'invoices': InvoiceSerializer(invoices, many=True).data,
                'total_spent': str(spent),
            })
        return Response({
            'customer': CustomerSerializer(customer).data,
            'vehicles': blocks,
            'totals': {
                'total_spent': str(total_spent),
                'open_work_orders': open_orders,
                'work_orders': sum(len(b['work_orders']) for b in blocks),
                'invoices': sum(len(b['invoices']) for b in blocks),
                'unpaid': str(unpaid),
            },
        })


class PartListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = PartSerializer
    pagination_class = None

    def perform_create(self, serializer):
        """الرصيد الافتتاحي بيتسجل كحركة مخزن، عشان الرصيد يبقى دايمًا من الحركات."""
        try:
            opening = int(self.request.data.get('stock_qty') or 0)
        except (TypeError, ValueError):
            raise ValidationError({'stock_qty': tr(
                self.request, 'الرصيد الافتتاحي لازم يكون رقم صحيح',
                'The opening stock must be a whole number')})
        if opening < 0:
            raise ValidationError({'stock_qty': tr(
                self.request, 'الرصيد الافتتاحي مينفعش يكون بالسالب',
                'The opening stock cannot be negative')})
        part = serializer.save()
        if opening > 0:
            part.stock_qty = opening
            part.save(update_fields=['stock_qty'])
            StockMovement.objects.create(part=part, kind=StockMovement.Kind.IN, quantity=opening,
                                         reason='رصيد افتتاحي')
            audit.log(self.request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                      before={'stock_qty': 0}, after={'stock_qty': opening, 'reason': 'رصيد افتتاحي'})

    def get_queryset(self):
        qs = Part.objects.all()
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(name_ar__icontains=search) | Q(name_en__icontains=search) | Q(code__icontains=search))
        if self.request.query_params.get('low') == '1':
            qs = qs.filter(stock_qty__lte=F('reorder_level'))
        return qs


class PartDetailView(AuditDeleteMixin, generics.RetrieveUpdateDestroyAPIView):
    def audit_label(self, obj):
        return obj.name_ar

    permission_classes = [IsStaffUser]
    serializer_class = PartSerializer
    queryset = Part.objects.all()

    def update(self, request, *args, **kwargs):
        if 'stock_qty' in request.data:
            return Response({'detail': tr(
                request,
                'الرصيد مابيتعدلش من هنا. سجّل حركة مخزن (إضافة أو صرف أو جرد) '
                'عشان يفضل مسجل مين غيّر الرصيد وليه.',
                'The stock is not edited here. Record a stock movement (in, out or count) so who '
                'changed the stock and why stays on record.')},
                            status=status.HTTP_400_BAD_REQUEST)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        part = self.get_object()
        # Deleting a part would silently erase its stock history. Only the automatic opening
        # balance entry (a part added by mistake) may go with it; any real movement blocks.
        history = part.movements.exclude(reason='رصيد افتتاحي', work_order=None, purchase=None,
                                         kind=StockMovement.Kind.IN)
        if history.exists() or part.movements.count() > 1:
            return Response({'detail': tr(
                request,
                'مش ممكن نحذف القطعة دي لأن عليها حركات مخزن (توريد أو صرف أو جرد). '
                'الحذف هيمسح سجل الحركات.',
                'This part has stock movements (receive, issue or count), so it cannot be '
                'deleted. Deleting would erase that history.')},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({'detail': tr(
                request,
                'مش ممكن نحذف القطعة دي لأنها مصروفة على أوامر شغل. '
                'خليها غير متاحة بدل ما تحذفها.',
                'This part is used on work orders, so it cannot be deleted. Make it inactive '
                'instead of deleting it.')},
                            status=status.HTTP_400_BAD_REQUEST)


class PartAdjustView(views.APIView):
    """إضافة أو صرف أو تسوية رصيد قطعة غيار."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        part = get_object_or_404(Part, pk=pk)
        kind = request.data.get('kind')
        if kind not in StockMovement.Kind.values:
            return Response({'detail': tr(request, 'نوع الحركة غير صحيح', 'Invalid movement type')},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            qty = int(request.data.get('quantity') or 0)
        except (TypeError, ValueError):
            return Response({'detail': tr(request, 'الكمية غير صحيحة', 'Invalid quantity')},
                            status=status.HTTP_400_BAD_REQUEST)
        if qty <= 0:
            return Response({'detail': tr(request, 'الكمية لازم تكون أكبر من صفر',
                                          'The quantity must be greater than zero')},
                            status=status.HTTP_400_BAD_REQUEST)

        stock_before = part.stock_qty
        if kind == StockMovement.Kind.IN:
            part.stock_qty += qty
        elif kind == StockMovement.Kind.OUT:
            if part.stock_qty < qty:
                return Response({'detail': tr(request, f'الرصيد المتاح {part.stock_qty} فقط',
                                              f'Only {part.stock_qty} left in stock')},
                            status=status.HTTP_400_BAD_REQUEST)
            part.stock_qty -= qty
        else:  # adjust = الرصيد الفعلي بعد الجرد
            part.stock_qty = qty
        part.save(update_fields=['stock_qty'])
        movement = StockMovement.objects.create(
            part=part, kind=kind, quantity=qty, reason=request.data.get('reason', ''),
        )
        audit.log(request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                  before={'stock_qty': stock_before},
                  after={'stock_qty': part.stock_qty, 'kind': kind, 'quantity': qty,
                         'reason': request.data.get('reason', '')})
        return Response({'part': PartSerializer(part).data, 'movement': StockMovementSerializer(movement).data})


class PartMovementsView(views.APIView):
    """آخر حركات المخزن على قطعة غيار (الأحدث الأول)."""
    permission_classes = [IsStaffUser]

    def get(self, request, pk):
        part = get_object_or_404(Part, pk=pk)
        try:
            limit = int(request.query_params.get('limit') or 10)
        except (TypeError, ValueError):
            limit = 10
        limit = max(1, min(limit, 50))
        movements = (part.movements.select_related('work_order')
                     .order_by('-created_at', '-id')[:limit])
        return Response(StockMovementSerializer(movements, many=True).data)


class WorkOrderListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = WorkOrderSerializer
    pagination_class = None

    def get_queryset(self):
        qs = WorkOrder.objects.select_related('customer', 'vehicle', 'booking').prefetch_related('items', 'part_usages', 'quotations__lines', 'inspections__items', 'tasks', 'quality_reviews', 'warranty_claims')
        st = self.request.query_params.get('status')
        if st in WorkOrder.Status.values:
            qs = qs.filter(status=st)
        if self.request.query_params.get('open') == '1':
            qs = qs.exclude(status__in=[WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED])
        customer = self.request.query_params.get('customer')
        if customer:
            qs = qs.filter(customer_id=customer)
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(number__icontains=search) | Q(customer__name__icontains=search) |
                           Q(customer__phone__icontains=search) | Q(vehicle__plate_number__icontains=search))
        return qs


def work_order_locked(request):
    return tr(request,
              'أمر الشغل ده اتسلّم للعميل، فبنوده وقطعه وإجمالياته اتقفلت. '
              'لو فيه تعديل لازم اعمل أمر شغل جديد.',
              'This work order was delivered to the customer, so its lines, parts and totals are '
              'locked. If something needs changing, create a new work order.')


def needs_approval(request):
    return tr(request,
              'أمر الشغل ده عليه مقايسة، ومينفعش يتضاف عليه شغل أو قطع من برّه المقايسة. '
              'اعمل نسخة جديدة من المقايسة، ضيف فيها البند، وخلّي العميل يوافق عليه '
              'وبعدها نفّذ البنود المعتمدة.',
              'This work order has a quotation, so work or parts cannot be added outside that '
              'quotation. Create a new version of the quotation, add the line to it, get the '
              'customer to approve it, then apply the approved lines.')


def work_order_needs_approval(pk):
    """أمر الشغل اللي عليه مقايسة حالية: أي شغل زيادة لازم يعدّي من المقايسة (بموافقة موثقة)."""
    from .models import Quotation
    from .addons import enabled
    if not enabled('quotations'):
        return False
    return Quotation.objects.filter(work_order_id=pk).exclude(status=Quotation.Status.SUPERSEDED).exists()


def work_order_is_delivered(pk):
    return WorkOrder.objects.filter(pk=pk, status=WorkOrder.Status.DELIVERED).exists()


class WorkOrderDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = WorkOrderSerializer
    queryset = WorkOrder.objects.select_related('customer', 'vehicle').prefetch_related('items', 'part_usages', 'quotations__lines', 'inspections__items', 'tasks', 'quality_reviews', 'warranty_claims')

    def update(self, request, *args, **kwargs):
        order = self.get_object()
        if order.status == WorkOrder.Status.DELIVERED and any(k not in ('status', 'notes') for k in request.data):
            return Response({'detail': work_order_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        before = serializer.instance.status
        order = serializer.save()
        if order.status != before:
            audit.log(self.request, AuditLog.Action.WORK_ORDER_STATUS, order, order.number,
                      before={'status': before}, after={'status': order.status})


class WorkOrderItemListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = WorkOrderItemSerializer
    pagination_class = None

    def get_queryset(self):
        return WorkOrderItem.objects.filter(work_order_id=self.kwargs['pk'])

    def create(self, request, *args, **kwargs):
        if work_order_is_delivered(self.kwargs['pk']):
            return Response({'detail': work_order_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        if work_order_needs_approval(self.kwargs['pk']):
            return Response({'detail': needs_approval(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)


class WorkOrderItemDetailView(AuditDeleteMixin, generics.DestroyAPIView):
    def audit_label(self, obj):
        return f'{obj.work_order.number}: {obj.description}'

    def audit_before(self, obj):
        return {'quantity': str(obj.quantity), 'unit_price': str(obj.unit_price)}

    permission_classes = [IsStaffUser]
    serializer_class = WorkOrderItemSerializer
    queryset = WorkOrderItem.objects.all()
    lookup_url_kwarg = 'item_id'

    def destroy(self, request, *args, **kwargs):
        if work_order_is_delivered(self.kwargs['pk']):
            return Response({'detail': work_order_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)


class WorkOrderPartListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = PartUsageSerializer
    pagination_class = None

    def get_queryset(self):
        return PartUsage.objects.filter(work_order_id=self.kwargs['pk']).select_related('part')

    def create(self, request, *args, **kwargs):
        if work_order_is_delivered(self.kwargs['pk']):
            return Response({'detail': work_order_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        if work_order_needs_approval(self.kwargs['pk']):
            return Response({'detail': needs_approval(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        usage = serializer.save()
        part = usage.part
        if usage.customer_supplied:
            audit.log(self.request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                      before={'stock_qty': part.stock_qty}, after={
                          'stock_qty': part.stock_qty, 'kind': 'customer_supplied', 'quantity': usage.quantity,
                          'reason': f'قطعة من العميل على أمر شغل {usage.work_order.number} (مفيش خصم من المخزن)'})
            return
        part.refresh_from_db(fields=['stock_qty'])
        audit.log(self.request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                  before={'stock_qty': part.stock_qty + usage.quantity},
                  after={'stock_qty': part.stock_qty, 'kind': 'out', 'quantity': usage.quantity,
                         'reason': f'صرف على أمر شغل {usage.work_order.number}'})


class WorkOrderPartDetailView(views.APIView):
    """حذف قطعة مصروفة وإرجاعها للمخزن."""
    permission_classes = [IsStaffUser]

    def delete(self, request, pk, usage_id):
        if work_order_is_delivered(pk):
            return Response({'detail': work_order_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        usage = get_object_or_404(PartUsage.objects.select_related('part', 'work_order'), pk=usage_id, work_order_id=pk)
        part = usage.part
        if usage.customer_supplied:
            audit.log(request, AuditLog.Action.DELETE, usage, part.name_ar, object_type='partusage',
                      before={'customer_supplied': True, 'quantity': usage.quantity,
                              'work_order': usage.work_order.number}, after=None)
            usage.delete()
            return Response(status=status.HTTP_204_NO_CONTENT)
        stock_before = part.stock_qty
        part.stock_qty += usage.quantity
        part.save(update_fields=['stock_qty'])
        StockMovement.objects.create(part=part, kind=StockMovement.Kind.IN, quantity=usage.quantity,
                                     reason=f'إرجاع من أمر شغل {usage.work_order.number}')
        audit.log(request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar,
                  before={'stock_qty': stock_before},
                  after={'stock_qty': part.stock_qty, 'kind': 'in', 'quantity': usage.quantity,
                         'reason': f'إرجاع من أمر شغل {usage.work_order.number}'})
        usage.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WorkOrderInvoiceView(views.APIView):
    """إنشاء فاتورة من أمر شغل ببنود الأجرة وقطع الغيار."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        wo = get_object_or_404(WorkOrder.objects.prefetch_related('items', 'part_usages__part'), pk=pk)
        existing = wo.invoices.first()
        if existing:
            return Response({'detail': tr(request,
                                              f'فيه فاتورة بالفعل لأمر الشغل ده: {existing.number}',
                                              f'This work order already has an invoice: '
                                              f'{existing.number}')},
                            status=status.HTTP_400_BAD_REQUEST)

        items = list(wo.items.all())
        # القطع اللي رجعت للمخزن (أمر ملغي) مش بتتحسب على العميل
        usages = [u for u in wo.part_usages.all() if u.returned_at is None]

        # أمر شغل ملغي من غير أي بند: مفيش حاجة تتحسب، فالفاتورة هتطلع فاضية
        if wo.status == WorkOrder.Status.CANCELLED and not items and not usages:
            return Response({'detail': tr(
                request,
                'أمر الشغل ده ملغي ومفيهوش أي بنود (أجرة أو قطع غيار)، '
                'فمفيش حاجة تتحسب على العميل. ضيف بند أجرة الأول لو فيه '
                'رسم تشخيص مثلًا، وبعدها اعمل الفاتورة.',
                'This work order is cancelled and has no lines (labour or parts), so there is '
                'nothing to bill the customer. Add a labour line first if there is a diagnosis '
                'fee, then create the invoice.')},
                            status=status.HTTP_400_BAD_REQUEST)

        from .quotations import active_quotation
        invoice = Invoice.objects.create(
            work_order=wo, customer=wo.customer, vehicle=wo.vehicle,
            tax_rate=wo.tax_rate, discount=wo.discount, quotation=(active_quotation(wo) if enabled_addon('quotations') else None),
        )
        for item in items:
            InvoiceLine.objects.create(invoice=invoice, description=item.description,
                                       quantity=item.quantity, unit_price=item.unit_price)
        for usage in usages:
            InvoiceLine.objects.create(invoice=invoice, description=f'{usage.part.name_ar} ({usage.part.code})',
                                       quantity=usage.quantity, unit_price=usage.unit_price)
        return Response(InvoiceSerializer(invoice).data, status=status.HTTP_201_CREATED)


def invoice_locked(request):
    return tr(request,
              'بنود الفاتورة اتقفلت بعد ما اتعلّمت مرسلة أو مدفوعة أو ملغية. '
              'لو لازم تعدّل، رجّعها مسودة الأول (لو مفيش دفعات عليها).',
              'The invoice lines are locked once it is marked sent, paid or void. If you must '
              'change it, set it back to draft first (when no payments are recorded on it).')


class InvoiceListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = InvoiceSerializer
    pagination_class = None

    def get_queryset(self):
        qs = Invoice.objects.select_related('customer', 'vehicle', 'work_order').prefetch_related('lines')
        st = self.request.query_params.get('status')
        if st in Invoice.Status.values:
            qs = qs.filter(status=st)
        search = self.request.query_params.get('search', '').strip()
        if search:
            qs = qs.filter(Q(number__icontains=search) | Q(customer__name__icontains=search))
        return qs


class InvoiceDetailView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = InvoiceSerializer
    queryset = Invoice.objects.select_related('customer', 'vehicle').prefetch_related('lines', 'payments')

    def update(self, request, *args, **kwargs):
        if 'amount_paid' in request.data:
            return Response({'detail': tr(
                request,
                'المدفوع بيتحسب من الدفعات المسجلة على الفاتورة، '
                'فمينفعش يتكتب هنا. سجّل دفعة من زرار "تسجيل دفع".',
                'The paid amount comes from the payments recorded on the invoice, so it cannot be '
                'typed here. Record a payment with the "Record payment" button.')},
                            status=status.HTTP_400_BAD_REQUEST)
        invoice = self.get_object()
        if invoice.status != Invoice.Status.DRAFT and any(
                k in request.data for k in ('tax_rate', 'discount', 'customer', 'vehicle', 'work_order')):
            return Response({'detail': invoice_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        new_status = request.data.get('status')
        if new_status == Invoice.Status.SENT and not invoice.lines.exists():
            return Response({'detail': tr(
                request,
                'الفاتورة فاضية. ضيف بند واحد على الأقل قبل ما تعلّمها مرسلة.',
                'The invoice is empty. Add at least one line before marking it sent.')},
                            status=status.HTTP_400_BAD_REQUEST)
        if new_status in (Invoice.Status.VOID, Invoice.Status.DRAFT) and invoice.recorded_payments() > 0:
            msg = tr(
                request,
                'الفاتورة دي عليها دفعات مسجلة، فمينفعش تتلغي.'
                if new_status == Invoice.Status.VOID else
                'الفاتورة دي عليها دفعات مسجلة، فمينفعش ترجع مسودة.',
                'This invoice has recorded payments, so it cannot be voided.'
                if new_status == Invoice.Status.VOID else
                'This invoice has recorded payments, so it cannot go back to draft.')
            return Response({'detail': msg}, status=status.HTTP_400_BAD_REQUEST)
        if new_status == Invoice.Status.DRAFT and invoice.status in (Invoice.Status.PAID, Invoice.Status.VOID):
            return Response({'detail': tr(
                request,
                'الفاتورة المدفوعة أو الملغية مينفعش ترجع مسودة.',
                'A paid or void invoice cannot go back to draft.')},
                            status=status.HTTP_400_BAD_REQUEST)
        return super().update(request, *args, **kwargs)


class InvoiceLineListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsStaffUser]
    serializer_class = InvoiceLineSerializer
    pagination_class = None

    def get_queryset(self):
        return InvoiceLine.objects.filter(invoice_id=self.kwargs['pk'])

    def create(self, request, *args, **kwargs):
        invoice = get_object_or_404(Invoice, pk=self.kwargs['pk'])
        if invoice.status != Invoice.Status.DRAFT:
            return Response({'detail': invoice_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)


class InvoiceLineDetailView(AuditDeleteMixin, generics.DestroyAPIView):
    def audit_label(self, obj):
        return f'{obj.invoice.number}: {obj.description}'

    def audit_before(self, obj):
        return {'quantity': str(obj.quantity), 'unit_price': str(obj.unit_price)}

    permission_classes = [IsStaffUser]
    serializer_class = InvoiceLineSerializer
    queryset = InvoiceLine.objects.all()
    lookup_url_kwarg = 'line_id'

    def destroy(self, request, *args, **kwargs):
        line = self.get_object()
        if line.invoice.status != Invoice.Status.DRAFT:
            return Response({'detail': invoice_locked(request)}, status=status.HTTP_400_BAD_REQUEST)
        return super().destroy(request, *args, **kwargs)


class InvoicePayView(views.APIView):
    """تسجيل دفعة على الفاتورة — المدفوع بيتحسب من الدفعات المسجلة."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk):
        invoice = get_object_or_404(Invoice.objects.prefetch_related('lines', 'payments'), pk=pk)
        if invoice.status == Invoice.Status.VOID:
            return Response({'detail': tr(request, 'الفاتورة دي ملغية، مينفعش يتسجل عليها دفع',
                                          'This invoice is void, so no payment can be recorded on it')},
                            status=status.HTTP_400_BAD_REQUEST)
        if invoice.status == Invoice.Status.DRAFT:
            return Response({'detail': tr(
                request,
                'الفاتورة لسه مسودة. علّمها مرسلة الأول وبعدها سجّل الدفع',
                'The invoice is still a draft. Mark it sent first, then record the payment')},
                            status=status.HTTP_400_BAD_REQUEST)
        balance = invoice.balance
        if balance <= 0:
            return Response({'detail': tr(request, 'الفاتورة مدفوعة بالكامل بالفعل',
                                          'The invoice is already fully paid')},
                            status=status.HTTP_400_BAD_REQUEST)

        raw = request.data.get('amount')
        try:
            amount = balance if raw in (None, '') else Decimal(str(raw))
        except (InvalidOperation, TypeError, ValueError):
            return Response({'detail': tr(request, 'المبلغ غير صحيح', 'Invalid amount')},
                            status=status.HTTP_400_BAD_REQUEST)
        if amount <= 0:
            return Response({'detail': tr(request, 'المبلغ لازم يكون أكبر من صفر',
                                          'The amount must be greater than zero')},
                            status=status.HTTP_400_BAD_REQUEST)
        if amount > balance:
            return Response({'detail': tr(request,
                                              f'المبلغ أكبر من المتبقي على الفاتورة ({balance})',
                                              f'The amount is more than the balance left on the '
                                              f'invoice ({balance})')},
                            status=status.HTTP_400_BAD_REQUEST)

        paid_before = invoice.amount_paid
        status_before = invoice.status
        method = request.data.get('method') or 'cash'
        if method not in PayMethod.values:
            return Response({'detail': tr(request, 'طريقة الدفع غير صحيحة', 'Invalid payment method')},
                            status=status.HTTP_400_BAD_REQUEST)
        InvoicePayment.objects.create(invoice=invoice, amount=amount.quantize(Decimal('0.01')), method=method,
                                      note=str(request.data.get('note') or '')[:200])
        invoice.recalc_amount_paid()
        audit.log(request, AuditLog.Action.PAYMENT_CREATE, invoice, getattr(invoice, 'number', invoice.pk),
                  before={'amount_paid': str(paid_before), 'status': status_before},
                  after={'amount_paid': str(invoice.amount_paid), 'status': invoice.status,
                         'payment': str(amount.quantize(Decimal('0.01'))), 'method': method})
        return Response(InvoiceSerializer(invoice).data)


class InvoicePaymentReverseView(views.APIView):
    """عكس دفعة غلط: بيتسجل قيد عكسي بالسالب ومحدش بيمسح الدفعة الأصلية."""
    permission_classes = [IsStaffUser]

    def post(self, request, pk, payment_id):
        invoice = get_object_or_404(Invoice.objects.prefetch_related('lines', 'payments'), pk=pk)
        payment = get_object_or_404(InvoicePayment, pk=payment_id, invoice=invoice)
        if payment.amount <= 0 or payment.reversal_of_id:
            return Response({'detail': tr(request, 'ده قيد عكسي بالفعل، مينفعش يتعكس.',
                                          'This is already a reversal entry, so it cannot be reversed.')},
                            status=status.HTTP_400_BAD_REQUEST)
        if hasattr(payment, 'reversed_by'):
            return Response({'detail': tr(request, 'الدفعة دي اتعكست قبل كده.',
                                          'This payment was already reversed.')},
                            status=status.HTTP_400_BAD_REQUEST)
        reason = str(request.data.get('note') or '').strip()[:120]  # فاضي أو مش مبعوت = عادي
        note = f'عكس دفعة #{payment.id}' + (f': {reason}' if reason else '')
        paid_before, status_before = invoice.amount_paid, invoice.status
        # الإنشاء وإعادة الحساب في معاملة واحدة: لو حاجة فشلت، مفيش قيد عكسي ناقص يفضل متسجل
        with transaction.atomic():
            reversal = InvoicePayment.objects.create(invoice=invoice, amount=-payment.amount, note=note,
                                                     method=payment.method, reversal_of=payment)
            invoice.recalc_amount_paid()
        audit.log(request, AuditLog.Action.PAYMENT_REVERSE, invoice, getattr(invoice, 'number', invoice.pk),
                  before={'amount_paid': str(paid_before), 'status': status_before,
                          'payment_id': payment.id, 'payment_amount': str(payment.amount)},
                  after={'amount_paid': str(invoice.amount_paid), 'status': invoice.status,
                         'reversal_id': reversal.id, 'note': note})
        invoice = Invoice.objects.prefetch_related('lines', 'payments').get(pk=invoice.pk)
        return Response(InvoiceSerializer(invoice).data)


class SiteInfoView(views.APIView):
    """بيانات الموقع العامة: العنوان والتليفون والخريطة ومواعيد العمل — مصدر واحد للفوتر والصفحة الرئيسية."""
    permission_classes = []
    authentication_classes = []

    def get(self, request):
        from locations.models import Location
        from sitecontent.models import SiteContent
        from sitecontent.serializers import SiteContentSerializer

        lang = (request.query_params.get('lang') or 'ar').lower()
        location = Location.objects.filter(is_active=True).order_by('sort_order', '-created_at').first()
        settings_row = WorkshopSettings.get_solo()
        location_data = None
        if location:
            location_data = {
                'id': location.id,
                'name': location.name_en if lang == 'en' and location.name_en else location.name_ar,
                'address': location.address_en if lang == 'en' and location.address_en else location.address_ar,
                'phone': location.phone or '',
                'whatsapp': location.whatsapp or '',
                'latitude': str(location.latitude) if location.latitude is not None else None,
                'longitude': str(location.longitude) if location.longitude is not None else None,
                'google_maps_url': location.google_maps_url or '',
                'embed_url': location.embed_url,
            }
        content = SiteContent.get_solo()
        data = SiteContentSerializer(content).data
        data.pop('updated_at', None)
        data.pop('is_published', None)
        phone = (location_data or {}).get('phone', '')
        return Response({
            'location': location_data,
            'phone': phone,
            'whatsapp': (location_data or {}).get('whatsapp') or phone,
            'hours': {
                'open_time': str(settings_row.open_time)[:5],
                'close_time': str(settings_row.close_time)[:5],
                'working_days': [int(d) for d in settings_row.day_list],
            },
            'opening_hours': settings_row.get_hours(),
            'published': content.is_published,
            'content': data,
        })


class WorkshopStatsView(views.APIView):
    """أرقام سريعة للوحة الورشة."""
    permission_classes = [IsStaffUser]

    def get(self, request):
        today = date.today()
        open_orders = WorkOrder.objects.exclude(status__in=[WorkOrder.Status.DELIVERED, WorkOrder.Status.CANCELLED])
        low = Part.objects.filter(stock_qty__lte=F('reorder_level'), is_active=True)
        unpaid = list(Invoice.objects.prefetch_related('lines').exclude(
            status__in=[Invoice.Status.PAID, Invoice.Status.VOID, Invoice.Status.DRAFT]))
        return Response({
            'open_work_orders': open_orders.count(),
            'in_progress': open_orders.filter(status=WorkOrder.Status.IN_PROGRESS).count(),
            'waiting_parts': open_orders.filter(status=WorkOrder.Status.WAITING_PARTS).count(),
            'today_bookings': Booking.objects.filter(preferred_date=today).exclude(status=Booking.Status.CANCELLED).count(),
            'pending_bookings': Booking.objects.filter(status=Booking.Status.PENDING).count(),
            'low_stock_parts': low.count(),
            'low_stock_names': [p.name_ar for p in low[:5]],
            'unpaid_invoices': len(unpaid),
            'unpaid_total': sum((i.balance for i in unpaid), Decimal('0')),
            'low_stock': [{'id': p.id, 'name': p.name_ar, 'stock_qty': p.stock_qty,
                           'reorder_level': p.reorder_level}
                          for p in low.order_by('stock_qty', 'name_ar')],
            **(self.analytics(request) if request.user.is_superuser else {}),
        })

    def analytics(self, request):
        """أرقام الفترة (للمدير بس: فيها الإيراد والربح): كلها بتتحسب من أوامر الشغل المقفولة (تم العمل / تم التسليم) والدفعات الفعلية."""
        from collections import defaultdict
        from datetime import timedelta

        from django.db.models import Count, Sum
        from django.utils import timezone

        try:
            days = int(request.query_params.get('days', 30))
        except (TypeError, ValueError):
            days = 30
        days = max(1, min(days, 365))
        start = timezone.localdate() - timedelta(days=days - 1)
        start_dt = timezone.make_aware(datetime.combine(start, datetime.min.time()))
        closed = WorkOrder.objects.filter(
            status__in=WorkOrder.CLOSED_STATUSES, closed_at__gte=start_dt,
        ).select_related('customer').prefetch_related('items__service', 'part_usages__part')

        revenue = Decimal('0')
        parts_cost = Decimal('0')
        labor_rev = Decimal('0')
        parts_rev = Decimal('0')
        by_day = defaultdict(lambda: Decimal('0'))
        services = defaultdict(lambda: {'orders': set(), 'revenue': Decimal('0')})
        parts = defaultdict(lambda: {'quantity': 0, 'revenue': Decimal('0')})
        techs = defaultdict(lambda: {'orders': 0, 'revenue': Decimal('0'), 'seconds': 0.0})
        for wo in closed:
            rev = wo.subtotal
            revenue += rev
            labor_rev += wo.labor_total
            parts_rev += wo.parts_total
            day = timezone.localtime(wo.closed_at).date().isoformat()
            by_day[day] += rev
            for it in wo.items.all():
                name = it.service.name_ar if it.service_id else it.description
                services[name]['orders'].add(wo.id)
                services[name]['revenue'] += it.total
            for u in wo.part_usages.all():
                if u.returned_at is not None:
                    continue
                if u.customer_supplied:
                    parts[u.part.name_ar]['revenue'] += u.total
                    continue
                parts_cost += u.cost_total
                parts[u.part.name_ar]['quantity'] += u.quantity
                parts[u.part.name_ar]['revenue'] += u.total
            tech = (wo.technician or '').strip() or tr(request, 'من غير فني', 'No technician')
            techs[tech]['orders'] += 1
            techs[tech]['revenue'] += rev
            techs[tech]['seconds'] += (wo.closed_at - wo.opened_at).total_seconds()

        payments = InvoicePayment.objects.filter(paid_at__gte=start_dt).aggregate(total=Sum('amount'))['total'] or Decimal('0')
        money = lambda v: str(Decimal(v).quantize(Decimal('0.01')))

        repeat = (WorkOrder.objects.filter(status__in=WorkOrder.CLOSED_STATUSES)
                  .values('customer_id', 'customer__name', 'customer__phone')
                  .annotate(orders=Count('id')).filter(orders__gte=2).order_by('-orders', 'customer__name')[:10])
        customers_total = WorkOrder.objects.filter(status__in=WorkOrder.CLOSED_STATUSES) \
            .values('customer_id').distinct().count()
        spent = {}
        for row in repeat:
            spent[row['customer_id']] = sum(
                (w.subtotal for w in WorkOrder.objects.filter(
                    customer_id=row['customer_id'], status__in=WorkOrder.CLOSED_STATUSES)
                 .prefetch_related('items', 'part_usages', 'quotations__lines', 'inspections__items', 'tasks', 'quality_reviews', 'warranty_claims')), Decimal('0'))
        closed_count = len(closed)
        return {
            'period_days': days,
            'period_start': start.isoformat(),
            'closed_orders': closed_count,
            'revenue': money(revenue),
            'labor_revenue': money(labor_rev),
            'parts_revenue': money(parts_rev),
            'parts_cost': money(parts_cost),
            'profit': money(revenue - parts_cost),
            'average_order': money(revenue / closed_count) if closed_count else '0.00',
            'collected': money(payments),
            'revenue_by_day': [{'date': d, 'revenue': money(v)} for d, v in sorted(by_day.items())],
            'top_services': [
                {'name': n, 'orders': len(v['orders']), 'revenue': money(v['revenue'])}
                for n, v in sorted(services.items(), key=lambda kv: (-len(kv[1]['orders']), -kv[1]['revenue']))[:5]],
            'top_parts': [
                {'name': n, 'quantity': v['quantity'], 'revenue': money(v['revenue'])}
                for n, v in sorted(parts.items(), key=lambda kv: (-kv[1]['quantity'], -kv[1]['revenue']))[:5]],
            'technicians': [
                {'name': n, 'orders': v['orders'], 'revenue': money(v['revenue']),
                 'avg_days': round(v['seconds'] / v['orders'] / 86400, 1)}
                for n, v in sorted(techs.items(), key=lambda kv: (-kv[1]['orders'], kv[0]))],
            'repeat_customers': [
                {'id': r['customer_id'], 'name': r['customer__name'], 'phone': r['customer__phone'],
                 'orders': r['orders'], 'spent': money(spent[r['customer_id']])} for r in repeat],
            'repeat_customer_count': sum(1 for _ in WorkOrder.objects.filter(status__in=WorkOrder.CLOSED_STATUSES)
                                         .values('customer_id').annotate(n=Count('id')).filter(n__gte=2)),
            'customers_with_closed_orders': customers_total,
        }


TIME_RE = re.compile(r'^([01]\d|2[0-3]):[0-5]\d$')


class WorkshopSettingsView(views.APIView):
    permission_classes = [IsAdminUser]

    def _payload(self, s):
        return {
            'daily_capacity': s.daily_capacity, 'max_per_slot': s.max_per_slot,
            'slot_minutes': s.slot_minutes,
            'hours': s.get_hours(),
        }

    def get(self, request):
        return Response(self._payload(WorkshopSettings.get_solo()))

    def patch(self, request):

        s = WorkshopSettings.get_solo()
        data = request.data
        errors = {}

        limits = {
            'daily_capacity': (1, 60, 'عدد السيارات في اليوم'),
            'max_per_slot': (1, 20, 'أقصى عدد في نفس الميعاد'),
            'slot_minutes': (15, 240, 'مدة الميعاد'),
        }
        numbers = {}
        for field, (low, high, _label) in limits.items():
            if field in data:
                try:
                    value = int(data[field])
                except (TypeError, ValueError):
                    errors[field] = tr(request, 'لازم رقم صحيح', 'Must be a whole number')
                    continue
                if not (low <= value <= high):
                    errors[field] = tr(request, f'القيمة لازم تكون بين {low} و {high}',
                                       f'The value must be between {low} and {high}')
                else:
                    numbers[field] = value

        hours = None
        if 'hours' in data:
            raw = data['hours']
            rows = {}
            if isinstance(raw, list):
                for r in raw:
                    if isinstance(r, dict) and isinstance(r.get('day'), int) and 0 <= r['day'] <= 6:
                        rows[r['day']] = r
            if len(rows) != 7:
                errors['hours'] = tr(request, 'مواعيد العمل لازم تغطي الأيام السبعة',
                                     'Working hours must cover all seven days')
            else:
                hours = []
                for d in range(7):
                    closed = bool(rows[d].get('closed'))
                    open_, close = str(rows[d].get('open') or ''), str(rows[d].get('close') or '')
                    if not closed:
                        if not (TIME_RE.match(open_) and TIME_RE.match(close)):
                            errors['hours'] = tr(request, 'صيغة الوقت غلط، استخدم HH:MM',
                                                 'Wrong time format, use HH:MM')
                            break
                        if open_ >= close:
                            errors['hours'] = tr(request, 'وقت الفتح لازم يكون قبل وقت الإغلاق',
                                                 'Opening time must be before closing time')
                            break
                    hours.append({'day': d, 'closed': closed, 'open': open_ or '09:00', 'close': close or '18:00'})
                if hours is not None and 'hours' not in errors:
                    if all(r['closed'] for r in hours):
                        errors['hours'] = tr(request, 'اختار يوم عمل واحد على الأقل',
                                             'Pick at least one working day')
                    else:
                        slot = numbers.get('slot_minutes', s.slot_minutes)
                        for r in hours:
                            if r['closed']:
                                continue
                            h1, m1 = r['open'].split(':')
                            h2, m2 = r['close'].split(':')
                            if (int(h2) * 60 + int(m2)) - (int(h1) * 60 + int(m1)) < slot:
                                errors['slot_minutes'] = tr(
                                    request, 'مدة الميعاد أطول من يوم العمل كله',
                                    'The slot length is longer than the whole working day')
                                break
        if hours is None and 'slot_minutes' in numbers:
            for r in s.get_hours():
                if r['closed']:
                    continue
                h1, m1 = r['open'].split(':')
                h2, m2 = r['close'].split(':')
                if (int(h2) * 60 + int(m2)) - (int(h1) * 60 + int(m1)) < numbers['slot_minutes']:
                    errors['slot_minutes'] = tr(
                        request, 'مدة الميعاد أطول من يوم العمل كله',
                        'The slot length is longer than the whole working day')
                    break

        if errors:
            return Response(errors, status=status.HTTP_400_BAD_REQUEST)

        for field, value in numbers.items():
            setattr(s, field, value)
        if hours is not None:
            s.hours = hours
        s.save()
        return Response(self._payload(s))


class PublicInvoiceView(views.APIView):
    """فاتورة للعميل بلينك عام — قراءة فقط، من غير تسجيل دخول."""
    permission_classes = []
    authentication_classes = []

    def get(self, request, token):
        invoice = get_object_or_404(
            Invoice.objects.select_related('customer', 'vehicle', 'work_order').prefetch_related('lines'),
            public_token=token,
        )
        if invoice.status == Invoice.Status.VOID:
            return Response({'detail': tr(request, 'الفاتورة دي ملغية', 'This invoice is void')},
                            status=status.HTTP_404_NOT_FOUND)
        if invoice.status == Invoice.Status.DRAFT:
            return Response({'detail': tr(request, 'الفاتورة دي لسه مسودة ومتبعتتش للعميل',
                                          'This invoice is still a draft and was not sent to the '
                                          'customer')}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            'number': invoice.number,
            'issued_at': invoice.issued_at,
            'due_at': invoice.due_at,
            'status': invoice.status,
            'status_label': invoice.get_status_display(),
            'customer_name': invoice.customer.name,
            'customer_phone': invoice.customer.phone,
            'vehicle_label': invoice.vehicle.label if invoice.vehicle else '',
            'work_order_number': invoice.work_order.number if invoice.work_order else '',
            'lines': [
                {'description': l.description, 'quantity': str(l.quantity),
                 'unit_price': str(l.unit_price), 'total': str(l.total)}
                for l in invoice.lines.all()
            ],
            'subtotal': str(invoice.subtotal),
            'tax_rate': str(invoice.tax_rate),
            'tax_amount': str(invoice.tax_amount),
            'discount': str(invoice.discount),
            'amount_paid': str(invoice.amount_paid),
            'total': str(invoice.total),
            'balance': str(invoice.balance),
            'notes': invoice.notes,
        })
