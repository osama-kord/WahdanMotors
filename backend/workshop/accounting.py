"""الحسابات والمشتريات: مصروفات وتصنيفاتها، موردين، فواتير شراء بتزوّد المخزن عند الاستلام،
دفعات ومرتجعات للمورد، وتقارير مالية (إيراد / فواتير / محصّل / مديونيات / ربح فعلي)."""
from collections import defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import ProtectedError, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework import generics, serializers, status, views
from rest_framework.response import Response

from audit import logger as audit
from audit.models import AuditLog
from common.permissions import IsAdminUser, IsStaffUser

from .models import (Expense, ExpenseCategory, Invoice, InvoicePayment, PayMethod, Part, PurchaseInvoice,
                     PurchaseLine, StockMovement, Supplier, SupplierPayment, SupplierReturn, WorkOrder)

Q2 = Decimal('0.01')


def money(v):
    return str(Decimal(v or 0).quantize(Q2))


def parse_amount(raw):
    try:
        value = Decimal(str(raw))
    except (InvalidOperation, TypeError, ValueError):
        return None
    if not value.is_finite():
        return None
    return value.quantize(Q2)


def err(msg, code=status.HTTP_400_BAD_REQUEST):
    return Response({'detail': msg}, status=code)


# ---------------------------------------------------------------- المصروفات

class ExpenseCategorySerializer(serializers.ModelSerializer):
    expenses_count = serializers.SerializerMethodField()

    class Meta:
        model = ExpenseCategory
        fields = ['id', 'name', 'is_active', 'expenses_count']
        read_only_fields = ['id']

    def get_expenses_count(self, obj):
        return obj.expenses.count()

    def validate_name(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('اسم التصنيف مطلوب')
        dup = ExpenseCategory.objects.filter(name__iexact=value)
        if self.instance:
            dup = dup.exclude(pk=self.instance.pk)
        if dup.exists():
            raise serializers.ValidationError('فيه تصنيف بنفس الاسم ده')
        return value


class ExpenseSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    method_label = serializers.CharField(source='get_method_display', read_only=True)
    work_order_number = serializers.CharField(source='work_order.number', read_only=True, default='')

    class Meta:
        model = Expense
        fields = ['id', 'date', 'category', 'category_name', 'amount', 'method', 'method_label',
                  'description', 'work_order', 'work_order_number', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_amount(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError('المبلغ لازم يكون أكبر من صفر')
        return value

    def validate_category(self, value):
        if not value.is_active and not (self.instance and self.instance.category_id == value.id):
            raise serializers.ValidationError('التصنيف ده مش متاح')
        return value

    def validate_work_order(self, value):
        if value is not None and value.status == WorkOrder.Status.CANCELLED:
            raise serializers.ValidationError('أمر الشغل ده ملغي')
        return value


def _expense_snapshot(e):
    return {'date': str(e.date), 'category': e.category.name, 'amount': str(e.amount), 'method': e.method,
            'description': e.description, 'work_order': e.work_order.number if e.work_order_id else None}


class ExpenseCategoryListCreateView(generics.ListCreateAPIView):
    serializer_class = ExpenseCategorySerializer
    pagination_class = None
    queryset = ExpenseCategory.objects.all()

    def get_permissions(self):
        return [IsAdminUser()] if self.request.method == 'POST' else [IsStaffUser()]

    def perform_create(self, serializer):
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.EXPENSE_SAVE, obj, obj.name, object_type='expensecategory',
                  after={'name': obj.name})


class ExpenseCategoryDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = ExpenseCategorySerializer
    queryset = ExpenseCategory.objects.all()

    def perform_update(self, serializer):
        before = {'name': serializer.instance.name, 'is_active': serializer.instance.is_active}
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.EXPENSE_SAVE, obj, obj.name, object_type='expensecategory',
                  before=before, after={'name': obj.name, 'is_active': obj.is_active})

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.expenses.exists():
            return err('التصنيف عليه مصروفات. وقّفه (غير متاح) بدل ما تحذفه.')
        audit.log(request, AuditLog.Action.DELETE, obj, obj.name, object_type='expensecategory',
                  before={'name': obj.name})
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


def _range(request, default_days=30):
    today = timezone.localdate()
    d_from = parse_date(request.query_params.get('from') or '') or (today - timedelta(days=default_days - 1))
    d_to = parse_date(request.query_params.get('to') or '') or today
    return d_from, d_to


class ExpenseListCreateView(generics.ListCreateAPIView):
    serializer_class = ExpenseSerializer
    pagination_class = None

    def get_permissions(self):
        return [IsStaffUser()] if self.request.method == 'POST' else [IsAdminUser()]

    def get_queryset(self):
        qs = Expense.objects.select_related('category', 'work_order')
        p = self.request.query_params
        if p.get('from'):
            qs = qs.filter(date__gte=parse_date(p['from']) or date.min)
        if p.get('to'):
            qs = qs.filter(date__lte=parse_date(p['to']) or date.max)
        if p.get('category'):
            qs = qs.filter(category_id=p['category'])
        if p.get('work_order'):
            qs = qs.filter(work_order_id=p['work_order'])
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user)
        audit.log(self.request, AuditLog.Action.EXPENSE_SAVE, obj, f'{obj.category.name} {obj.amount}',
                  object_type='expense', after=_expense_snapshot(obj))


class ExpenseDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = ExpenseSerializer
    queryset = Expense.objects.select_related('category', 'work_order')

    def perform_update(self, serializer):
        before = _expense_snapshot(serializer.instance)
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.EXPENSE_SAVE, obj, f'{obj.category.name} {obj.amount}',
                  object_type='expense', before=before, after=_expense_snapshot(obj))

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        audit.log(request, AuditLog.Action.DELETE, obj, f'{obj.category.name} {obj.amount}',
                  object_type='expense', before=_expense_snapshot(obj))
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- الموردين

class SupplierSerializer(serializers.ModelSerializer):
    balance = serializers.SerializerMethodField()
    purchases_count = serializers.SerializerMethodField()

    class Meta:
        model = Supplier
        fields = ['id', 'name', 'phone', 'address', 'notes', 'is_active', 'balance', 'purchases_count',
                  'created_at']
        read_only_fields = ['id', 'created_at']

    def get_balance(self, obj):
        return money(supplier_balance(obj))

    def get_purchases_count(self, obj):
        return obj.purchases.count()

    def validate_name(self, value):
        value = (value or '').strip()
        if not value:
            raise serializers.ValidationError('اسم المورد مطلوب')
        dup = Supplier.objects.filter(name__iexact=value)
        if self.instance:
            dup = dup.exclude(pk=self.instance.pk)
        if dup.exists():
            raise serializers.ValidationError('فيه مورد بنفس الاسم ده')
        return value


def supplier_balance(supplier):
    """اللي علينا للمورد: فواتير مستلمة - مرتجعات - مدفوع."""
    purchases = supplier.purchases.filter(status=PurchaseInvoice.Status.RECEIVED).prefetch_related(
        'lines', 'payments', 'returns')
    return sum((p.balance for p in purchases), Decimal('0')).quantize(Q2)


class SupplierListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = SupplierSerializer
    pagination_class = None
    queryset = Supplier.objects.all()

    def perform_create(self, serializer):
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.SUPPLIER_SAVE, obj, obj.name, object_type='supplier',
                  after={'name': obj.name, 'phone': obj.phone})


class SupplierDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = SupplierSerializer
    queryset = Supplier.objects.all()

    def perform_update(self, serializer):
        o = serializer.instance
        before = {'name': o.name, 'phone': o.phone, 'is_active': o.is_active}
        obj = serializer.save()
        audit.log(self.request, AuditLog.Action.SUPPLIER_SAVE, obj, obj.name, object_type='supplier',
                  before=before, after={'name': obj.name, 'phone': obj.phone, 'is_active': obj.is_active})

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.purchases.exists() or obj.payments.exists():
            return err('المورد عنده فواتير شراء. وقّفه (غير متاح) بدل ما تحذفه.')
        audit.log(request, AuditLog.Action.DELETE, obj, obj.name, object_type='supplier', before={'name': obj.name})
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- فواتير الشراء

class PurchaseLineSerializer(serializers.ModelSerializer):
    part_name = serializers.CharField(source='part.name_ar', read_only=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    returned_qty = serializers.IntegerField(read_only=True)

    class Meta:
        model = PurchaseLine
        fields = ['id', 'part', 'part_name', 'quantity', 'unit_cost', 'total', 'returned_qty']
        read_only_fields = ['id']

    def validate_quantity(self, v):
        if v is None or v <= 0:
            raise serializers.ValidationError('الكمية لازم تكون أكبر من صفر')
        return v

    def validate_unit_cost(self, v):
        if v is None or v < 0:
            raise serializers.ValidationError('سعر الشراء مينفعش يكون بالسالب')
        return v


class PurchaseSerializer(serializers.ModelSerializer):
    supplier_name = serializers.CharField(source='supplier.name', read_only=True)
    status_label = serializers.CharField(source='get_status_display', read_only=True)
    lines = PurchaseLineSerializer(many=True)
    total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    paid = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    returned_total = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    payments = serializers.SerializerMethodField()
    returns = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseInvoice
        fields = ['id', 'number', 'supplier', 'supplier_name', 'supplier_ref', 'date', 'status', 'status_label',
                  'notes', 'received_at', 'lines', 'total', 'paid', 'returned_total', 'balance',
                  'payments', 'returns', 'created_at']
        read_only_fields = ['id', 'number', 'status', 'received_at', 'created_at']

    def get_payments(self, obj):
        return [{'id': p.id, 'amount': money(p.amount), 'method': p.method,
                 'method_label': p.get_method_display(), 'paid_at': str(p.paid_at), 'note': p.note}
                for p in obj.payments.all()]

    def get_returns(self, obj):
        return [{'id': r.id, 'part': r.line.part.name_ar, 'quantity': r.quantity, 'total': money(r.total),
                 'returned_at': str(r.returned_at), 'reason': r.reason} for r in obj.returns.select_related('line__part')]

    def validate_supplier(self, v):
        if not v.is_active and not (self.instance and self.instance.supplier_id == v.id):
            raise serializers.ValidationError('المورد ده مش متاح')
        return v

    def validate_lines(self, lines):
        if not lines:
            raise serializers.ValidationError('ضيف صنف واحد على الأقل')
        return lines

    def _write_lines(self, purchase, lines):
        purchase.lines.all().delete()
        for ln in lines:
            PurchaseLine.objects.create(purchase=purchase, **ln)

    @transaction.atomic
    def create(self, validated):
        lines = validated.pop('lines')
        purchase = PurchaseInvoice.objects.create(**validated)
        self._write_lines(purchase, lines)
        return purchase

    @transaction.atomic
    def update(self, instance, validated):
        lines = validated.pop('lines', None)
        for k, v in validated.items():
            setattr(instance, k, v)
        instance.save()
        if lines is not None:
            self._write_lines(instance, lines)
        return instance


def _purchase_qs():
    return PurchaseInvoice.objects.select_related('supplier').prefetch_related(
        'lines__part', 'lines__returns', 'payments', 'returns__line__part')


def _purchase_snapshot(p):
    return {'number': p.number, 'supplier': p.supplier.name, 'status': p.status, 'total': str(p.total),
            'lines': [{'part': l.part.name_ar, 'qty': l.quantity, 'cost': str(l.unit_cost)} for l in p.lines.all()]}


class PurchaseListCreateView(generics.ListCreateAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = PurchaseSerializer
    pagination_class = None

    def get_queryset(self):
        qs = _purchase_qs()
        p = self.request.query_params
        if p.get('supplier'):
            qs = qs.filter(supplier_id=p['supplier'])
        if p.get('status'):
            qs = qs.filter(status=p['status'])
        return qs

    def perform_create(self, serializer):
        obj = serializer.save(created_by=self.request.user)
        obj = _purchase_qs().get(pk=obj.pk)
        audit.log(self.request, AuditLog.Action.PURCHASE_SAVE, obj, obj.number, object_type='purchaseinvoice',
                  after=_purchase_snapshot(obj))


class PurchaseDetailView(generics.RetrieveUpdateDestroyAPIView):
    permission_classes = [IsAdminUser]
    serializer_class = PurchaseSerializer

    def get_queryset(self):
        return _purchase_qs()

    def update(self, request, *args, **kwargs):
        if self.get_object().status != PurchaseInvoice.Status.DRAFT:
            return err('فاتورة الشراء اتقفلت للتعديل بعد الاستلام. لو فيه مشكلة سجّل مرتجع للمورد.')
        return super().update(request, *args, **kwargs)

    def perform_update(self, serializer):
        before = _purchase_snapshot(serializer.instance)
        serializer.save()
        obj = _purchase_qs().get(pk=serializer.instance.pk)
        audit.log(self.request, AuditLog.Action.PURCHASE_SAVE, obj, obj.number, object_type='purchaseinvoice',
                  before=before, after=_purchase_snapshot(obj))

    def destroy(self, request, *args, **kwargs):
        obj = self.get_object()
        if obj.status == PurchaseInvoice.Status.RECEIVED:
            return err('الفاتورة اتستلمت ومينفعش تتحذف. سجّل مرتجع للمورد.')
        audit.log(request, AuditLog.Action.DELETE, obj, obj.number, object_type='purchaseinvoice',
                  before=_purchase_snapshot(obj))
        obj.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PurchaseReceiveView(views.APIView):
    """استلام الفاتورة: المخزن بيزيد بحركة إضافة لكل صنف، وسعر التكلفة بيتحدّث بمتوسط مرجّح."""
    permission_classes = [IsAdminUser]

    @transaction.atomic
    def post(self, request, pk):
        purchase = get_object_or_404(PurchaseInvoice.objects.select_for_update(), pk=pk)
        if purchase.status != PurchaseInvoice.Status.DRAFT:
            return err('الفاتورة دي اتستلمت أو اتلغت قبل كده.')
        lines = list(purchase.lines.select_related('part'))
        if not lines:
            return err('الفاتورة من غير أصناف.')
        for ln in lines:
            part = Part.objects.select_for_update().get(pk=ln.part_id)
            before = {'stock_qty': part.stock_qty, 'cost_price': str(part.cost_price)}
            on_hand = max(part.stock_qty, 0)
            new_total = on_hand + ln.quantity
            avg = ((Decimal(on_hand) * (part.cost_price or Decimal('0')) + Decimal(ln.quantity) * ln.unit_cost)
                   / Decimal(new_total)).quantize(Q2)
            part.stock_qty += ln.quantity
            part.cost_price = avg
            part.save(update_fields=['stock_qty', 'cost_price'])
            StockMovement.objects.create(part=part, kind=StockMovement.Kind.IN, quantity=ln.quantity,
                                         reason=f'استلام فاتورة شراء {purchase.number}', purchase=purchase)
            audit.log(request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar, before=before,
                      after={'stock_qty': part.stock_qty, 'cost_price': str(part.cost_price), 'kind': 'in',
                             'quantity': ln.quantity, 'reason': f'استلام فاتورة شراء {purchase.number}'})
        purchase.status = PurchaseInvoice.Status.RECEIVED
        purchase.received_at = timezone.now()
        purchase.save(update_fields=['status', 'received_at'])
        audit.log(request, AuditLog.Action.PURCHASE_RECEIVE, purchase, purchase.number,
                  object_type='purchaseinvoice', before={'status': 'draft'},
                  after={'status': 'received', 'total': str(purchase.total)})
        return Response(PurchaseSerializer(_purchase_qs().get(pk=pk)).data)


class PurchaseCancelView(views.APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, pk):
        purchase = get_object_or_404(PurchaseInvoice, pk=pk)
        if purchase.status != PurchaseInvoice.Status.DRAFT:
            return err('الإلغاء للمسودة بس. الفاتورة المستلمة بتتعالج بمرتجع للمورد.')
        purchase.status = PurchaseInvoice.Status.CANCELLED
        purchase.save(update_fields=['status'])
        audit.log(request, AuditLog.Action.PURCHASE_SAVE, purchase, purchase.number, object_type='purchaseinvoice',
                  before={'status': 'draft'}, after={'status': 'cancelled'})
        return Response(PurchaseSerializer(_purchase_qs().get(pk=pk)).data)


class PurchasePayView(views.APIView):
    permission_classes = [IsAdminUser]

    @transaction.atomic
    def post(self, request, pk):
        purchase = get_object_or_404(PurchaseInvoice.objects.select_for_update(), pk=pk)
        if purchase.status != PurchaseInvoice.Status.RECEIVED:
            return err('الدفع بيتسجل بعد استلام الفاتورة.')
        balance = _purchase_qs().get(pk=pk).balance
        if balance <= 0:
            return err('الفاتورة دي مسددة بالكامل.')
        raw = request.data.get('amount')
        amount = balance if raw in (None, '') else parse_amount(raw)
        if amount is None or amount <= 0:
            return err('المبلغ لازم يكون رقم أكبر من صفر.')
        if amount > balance:
            return err(f'المبلغ أكبر من المتبقي للمورد ({balance}).')
        method = request.data.get('method') or 'cash'
        if method not in PayMethod.values:
            return err('طريقة الدفع غير صحيحة.')
        paid_at = parse_date(str(request.data.get('paid_at') or '')) or timezone.localdate()
        pay = SupplierPayment.objects.create(supplier=purchase.supplier, purchase=purchase, amount=amount,
                                             method=method, paid_at=paid_at,
                                             note=str(request.data.get('note') or '')[:200],
                                             created_by=request.user)
        audit.log(request, AuditLog.Action.SUPPLIER_PAYMENT, purchase, purchase.number,
                  object_type='purchaseinvoice', before={'balance': str(balance)},
                  after={'balance': str(balance - amount), 'payment': str(amount), 'method': method,
                         'payment_id': pay.id})
        return Response(PurchaseSerializer(_purchase_qs().get(pk=pk)).data)


class PurchaseReturnView(views.APIView):
    """مرتجع للمورد: بينقص المخزن (بحركة صرف) وبينقص اللي علينا للمورد."""
    permission_classes = [IsAdminUser]

    @transaction.atomic
    def post(self, request, pk):
        purchase = get_object_or_404(PurchaseInvoice.objects.select_for_update(), pk=pk)
        if purchase.status != PurchaseInvoice.Status.RECEIVED:
            return err('المرتجع بيتسجل على فاتورة مستلمة.')
        line = purchase.lines.select_related('part').filter(pk=request.data.get('line')).first()
        if line is None:
            return err('الصنف ده مش في الفاتورة.')
        try:
            qty = int(request.data.get('quantity') or 0)
        except (TypeError, ValueError):
            return err('الكمية غير صحيحة.')
        if qty <= 0:
            return err('الكمية لازم تكون أكبر من صفر.')
        left = line.quantity - line.returned_qty
        if qty > left:
            return err(f'المتاح للإرجاع من الصنف ده {left} فقط.')
        part = Part.objects.select_for_update().get(pk=line.part_id)
        if part.stock_qty < qty:
            return err(f'رصيد المخزن {part.stock_qty} بس، مينفعش نرجّع {qty}.')
        before = {'stock_qty': part.stock_qty}
        part.stock_qty -= qty
        part.save(update_fields=['stock_qty'])
        reason = str(request.data.get('reason') or '')[:200]
        ret = SupplierReturn.objects.create(
            purchase=purchase, line=line, quantity=qty, unit_cost=line.unit_cost, reason=reason,
            returned_at=parse_date(str(request.data.get('returned_at') or '')) or timezone.localdate(),
            created_by=request.user)
        StockMovement.objects.create(part=part, kind=StockMovement.Kind.OUT, quantity=qty,
                                     reason=f'مرتجع للمورد {purchase.supplier.name} - {purchase.number}',
                                     purchase=purchase)
        audit.log(request, AuditLog.Action.STOCK_CHANGE, part, part.name_ar, before=before,
                  after={'stock_qty': part.stock_qty, 'kind': 'out', 'quantity': qty,
                         'reason': f'مرتجع للمورد {purchase.number}'})
        audit.log(request, AuditLog.Action.SUPPLIER_RETURN, purchase, purchase.number,
                  object_type='purchaseinvoice', before=None,
                  after={'part': part.name_ar, 'quantity': qty, 'amount': str(ret.total), 'reason': reason,
                         'return_id': ret.id})
        return Response(PurchaseSerializer(_purchase_qs().get(pk=pk)).data)


# ---------------------------------------------------------------- التقارير المالية

def _local_date(dt):
    return timezone.localtime(dt).date()


def _dt_range(d_from, d_to):
    tz = timezone.get_current_timezone()
    start = timezone.make_aware(datetime.combine(d_from, datetime.min.time()), tz)
    end = timezone.make_aware(datetime.combine(d_to + timedelta(days=1), datetime.min.time()), tz)
    return start, end


def wo_financials(wo):
    revenue = wo.subtotal
    parts_cost = sum((u.cost_total for u in wo.part_usages.all() if u.returned_at is None), Decimal('0'))
    linked = sum((e.amount for e in wo.expenses.all()), Decimal('0'))
    return {'revenue': revenue.quantize(Q2), 'parts_cost': parts_cost.quantize(Q2),
            'linked_expenses': linked.quantize(Q2),
            'net_profit': (revenue - parts_cost - linked).quantize(Q2)}


def _wo_qs():
    return WorkOrder.objects.select_related('customer', 'vehicle').prefetch_related(
        'items', 'part_usages__part', 'expenses')


def build_report(d_from, d_to, granularity='day'):
    start, end = _dt_range(d_from, d_to)
    key = (lambda d: d.isoformat()) if granularity == 'day' else (lambda d: d.strftime('%Y-%m'))
    rows = defaultdict(lambda: defaultdict(lambda: Decimal('0')))

    closed = list(_wo_qs().filter(status__in=WorkOrder.CLOSED_STATUSES, closed_at__gte=start, closed_at__lt=end))
    for wo in closed:
        f = wo_financials(wo)
        # بنفصل المصروف المرتبط (بيتحسب بتاريخه) عن الإيراد وتكلفة القطع
        b = rows[key(_local_date(wo.closed_at))]
        b['revenue'] += f['revenue']
        b['parts_cost'] += f['parts_cost']

    issued = list(Invoice.objects.prefetch_related('lines').filter(
        issued_at__gte=d_from, issued_at__lte=d_to).exclude(status__in=[Invoice.Status.DRAFT, Invoice.Status.VOID]))
    for inv in issued:
        rows[key(inv.issued_at)]['invoiced'] += inv.total

    by_method = defaultdict(lambda: Decimal('0'))
    for p in InvoicePayment.objects.filter(paid_at__gte=start, paid_at__lt=end):
        rows[key(_local_date(p.paid_at))]['collected'] += p.amount
        by_method[p.method] += p.amount

    exp_by_cat = defaultdict(lambda: Decimal('0'))
    linked_total = general_total = Decimal('0')
    exp_by_method = defaultdict(lambda: Decimal('0'))
    for e in Expense.objects.select_related('category').filter(date__gte=d_from, date__lte=d_to):
        rows[key(e.date)]['expenses'] += e.amount
        exp_by_cat[e.category.name] += e.amount
        exp_by_method[e.method] += e.amount
        if e.work_order_id:
            linked_total += e.amount
        else:
            general_total += e.amount

    purchases = PurchaseInvoice.objects.prefetch_related('lines').filter(
        status=PurchaseInvoice.Status.RECEIVED, received_at__gte=start, received_at__lt=end)
    purchases_total = Decimal('0')
    for p in purchases:
        purchases_total += p.total
        rows[key(_local_date(p.received_at))]['purchases'] += p.total
    sup_pay = Decimal('0')
    for sp in SupplierPayment.objects.filter(paid_at__gte=d_from, paid_at__lte=d_to):
        rows[key(sp.paid_at)]['supplier_payments'] += sp.amount
        sup_pay += sp.amount
    returns_total = sum((r.total for r in SupplierReturn.objects.filter(
        returned_at__gte=d_from, returned_at__lte=d_to)), Decimal('0'))

    totals = defaultdict(lambda: Decimal('0'))
    for r in rows.values():
        for k, v in r.items():
            totals[k] += v
    revenue, parts_cost = totals['revenue'], totals['parts_cost']
    expenses = totals['expenses']
    for r in rows.values():
        r['net_profit'] = r['revenue'] - r['parts_cost'] - r['expenses']

    open_invoices = list(Invoice.objects.prefetch_related('lines').exclude(
        status__in=[Invoice.Status.DRAFT, Invoice.Status.VOID, Invoice.Status.PAID]))
    today = timezone.localdate()
    receivables = sum((i.balance for i in open_invoices if i.balance > 0), Decimal('0'))
    overdue = sum((i.balance for i in open_invoices if i.balance > 0 and i.due_at and i.due_at < today),
                  Decimal('0'))
    owed = sum((supplier_balance(s) for s in Supplier.objects.all()), Decimal('0'))

    return {
        'from': d_from.isoformat(), 'to': d_to.isoformat(), 'granularity': granularity,
        'revenue': money(revenue),
        'invoiced': money(totals['invoiced']),
        'collected': money(totals['collected']),
        'receivables': money(receivables),
        'receivables_overdue': money(overdue),
        'parts_cost': money(parts_cost),
        'gross_profit': money(revenue - parts_cost),
        'expenses_total': money(expenses),
        'expenses_linked': money(linked_total),
        'expenses_general': money(general_total),
        'net_profit': money(revenue - parts_cost - expenses),
        'purchases_received': money(purchases_total),
        'supplier_returns': money(returns_total),
        'supplier_payments': money(sup_pay),
        'supplier_balance_owed': money(owed),
        'cash_in': money(totals['collected']),
        'cash_out': money(expenses + sup_pay),
        'cash_net': money(totals['collected'] - expenses - sup_pay),
        'collected_by_method': [{'method': m, 'label': PayMethod(m).label, 'amount': money(v)}
                                for m, v in sorted(by_method.items())],
        'expenses_by_category': [{'category': c, 'amount': money(v)}
                                 for c, v in sorted(exp_by_cat.items(), key=lambda kv: -kv[1])],
        'rows': [{'period': k, **{f: money(v.get(f, 0)) for f in (
            'revenue', 'invoiced', 'collected', 'parts_cost', 'expenses', 'net_profit', 'purchases',
            'supplier_payments')}} for k, v in sorted(rows.items())],
        'closed_orders': len(closed),
    }


class FinancialReportView(views.APIView):
    """تقرير مالي يومي أو شهري. الإيراد = أوامر شغل مقفولة، والمحصّل = الدفعات الفعلية، والمديونيات = المتبقي على الفواتير."""
    permission_classes = [IsAdminUser]

    def get(self, request):
        granularity = request.query_params.get('granularity', 'day')
        if granularity not in ('day', 'month'):
            return err('التجميع لازم يكون day أو month')
        d_from, d_to = _range(request, 30)
        month = request.query_params.get('month')
        if month:
            try:
                y, m = [int(x) for x in month.split('-')]
                d_from = date(y, m, 1)
                d_to = (date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1))
            except (ValueError, TypeError):
                return err('الشهر لازم يكون بالشكل YYYY-MM')
            granularity = 'day'
        if d_from > d_to:
            return err('تاريخ البداية بعد النهاية')
        if (d_to - d_from).days > 800:
            return err('الفترة طويلة أوي')
        return Response(build_report(d_from, d_to, granularity))


class WorkOrderProfitListView(views.APIView):
    """ربح كل أمر شغل مقفول في الفترة: إيراد - تكلفة قطع - مصروفات مرتبطة."""
    permission_classes = [IsAdminUser]

    def get(self, request):
        d_from, d_to = _range(request, 30)
        start, end = _dt_range(d_from, d_to)
        out = []
        for wo in _wo_qs().filter(status__in=WorkOrder.CLOSED_STATUSES, closed_at__gte=start, closed_at__lt=end
                                  ).order_by('-closed_at'):
            f = wo_financials(wo)
            out.append({'id': wo.id, 'number': wo.number, 'customer': wo.customer.name,
                        'vehicle': wo.vehicle.label if wo.vehicle_id else '',
                        'closed_at': wo.closed_at, **{k: money(v) for k, v in f.items()}})
        return Response({'from': d_from.isoformat(), 'to': d_to.isoformat(), 'orders': out,
                         'net_profit_total': money(sum((Decimal(o['net_profit']) for o in out), Decimal('0')))})


class WorkOrderProfitView(views.APIView):
    permission_classes = [IsAdminUser]

    def get(self, request, pk):
        wo = get_object_or_404(_wo_qs(), pk=pk)
        f = wo_financials(wo)
        return Response({'id': wo.id, 'number': wo.number, 'status': wo.status,
                         **{k: money(v) for k, v in f.items()},
                         'expenses': [{'id': e.id, 'date': str(e.date), 'amount': money(e.amount),
                                       'description': e.description} for e in wo.expenses.all()]})
