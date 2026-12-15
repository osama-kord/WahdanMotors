<?php

namespace App\Support;

use App\Models\Booking;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\InvoiceLine;
use App\Models\InvoicePayment;
use App\Models\Part;
use App\Models\PartUsage;
use App\Models\StockMovement;
use App\Models\Vehicle;
use App\Models\WorkOrder;
use App\Models\WorkOrderItem;

/**
 * أشكال الـ API — نفس حقول السيريالايزرز في نسخة Django بالظبط.
 */
class Serializers
{
    public static function vehicle(Vehicle $v): array
    {
        return [
            'id' => $v->id,
            'customer' => $v->customer_id,
            'customer_name' => $v->customer?->name,
            'label' => $v->label,
            'make' => $v->make,
            'model' => $v->model,
            'year' => $v->year,
            'plate_number' => $v->plate_number,
            'vin' => $v->vin,
            'color' => $v->color,
            'mileage' => $v->mileage,
            'last_service_mileage' => $v->last_service_mileage,
            'next_maintenance_date' => $v->next_maintenance_date?->format('Y-m-d'),
            'service_interval_months' => $v->service_interval_months,
            'service_interval_km' => $v->service_interval_km,
            'vehicle_type' => $v->vehicle_type,
            'notes' => $v->notes,
            'open_work_order' => $v->openWorkOrder(),
            'service_due' => $v->serviceDue(),
            'created_at' => $v->created_at?->toIso8601String(),
        ];
    }

    public static function part(Part $p): array
    {
        return [
            'id' => $p->id,
            'code' => $p->code,
            'name_ar' => $p->name_ar,
            'name_en' => $p->name_en,
            'unit' => $p->unit,
            'cost_price' => Money::fmt($p->cost_price),
            'sale_price' => Money::fmt($p->sale_price),
            'stock_qty' => $p->stock_qty,
            'reorder_level' => $p->reorder_level,
            'location' => $p->location,
            'is_active' => (bool) $p->is_active,
            'low_stock' => $p->low_stock,
            'stock_value' => $p->stock_value,
            'warranty_days' => $p->warranty_days,
            'created_at' => $p->created_at?->toIso8601String(),
        ];
    }

    public static function movement(StockMovement $m): array
    {
        return [
            'id' => $m->id,
            'part' => $m->part_id,
            'part_name' => $m->part?->name_ar,
            'kind' => $m->kind,
            'quantity' => $m->quantity,
            'reason' => $m->reason,
            'work_order' => $m->work_order_id,
            'work_order_number' => $m->workOrder?->number,
            'created_at' => $m->created_at?->toIso8601String(),
        ];
    }

    public static function workOrderItem(WorkOrderItem $i): array
    {
        return [
            'id' => $i->id,
            'work_order' => $i->work_order_id,
            'service' => $i->service_id,
            'description' => $i->description,
            'quantity' => Money::fmt($i->quantity),
            'unit_price' => Money::fmt($i->unit_price),
            'total' => $i->total,
            'quotation_line' => null,
            'warranty_days' => $i->warranty_days,
        ];
    }

    public static function partUsage(PartUsage $u): array
    {
        return [
            'id' => $u->id,
            'work_order' => $u->work_order_id,
            'part' => $u->part_id,
            'part_name' => $u->part?->name_ar,
            'quantity' => $u->quantity,
            'unit_price' => Money::fmt($u->unit_price),
            'total' => $u->total,
            'returned_at' => $u->returned_at?->toIso8601String(),
            'quotation_line' => null,
            'customer_supplied' => (bool) $u->customer_supplied,
            'warranty_days' => $u->warranty_days,
        ];
    }

    public static function workOrder(WorkOrder $wo): array
    {
        return [
            'id' => $wo->id,
            'number' => $wo->number,
            'customer' => $wo->customer_id,
            'customer_name' => $wo->customer?->name,
            'customer_phone' => $wo->customer?->phone,
            'vehicle' => $wo->vehicle_id,
            'vehicle_label' => $wo->vehicle?->label ?? '',
            'booking' => $wo->booking_id,
            'status' => $wo->status,
            'status_label' => WorkOrder::STATUS_LABELS[$wo->status] ?? $wo->status,
            'technician' => $wo->technician,
            'mileage_in' => $wo->mileage_in,
            'complaint' => $wo->complaint,
            'diagnosis' => $wo->diagnosis,
            'notes' => $wo->notes,
            'discount' => Money::fmt($wo->discount),
            'tax_rate' => Money::fmt($wo->tax_rate),
            'opened_at' => $wo->opened_at?->toIso8601String(),
            'closed_at' => $wo->closed_at?->toIso8601String(),
            'items' => $wo->items()->get()->map(fn ($i) => self::workOrderItem($i))->values(),
            'part_usages' => $wo->partUsages()->with('part')->get()->map(fn ($u) => self::partUsage($u))->values(),
            'labor_total' => $wo->labor_total,
            'parts_total' => $wo->parts_total,
            'subtotal' => $wo->subtotal,
            'tax_amount' => $wo->tax_amount,
            'total' => $wo->total,
            'invoice_count' => $wo->invoices()->count(),
            'allowed_next' => $wo->allowed_next,
            'quotation' => null,
            'inspections' => [],
            'technician_ref' => null,
            'technician_name' => '',
            'tasks' => ['total' => 0, 'open' => 0, 'done' => 0, 'overdue' => 0],
            'quality' => null,
            'origin_work_order' => $wo->origin_work_order_id,
            'origin_number' => $wo->originWorkOrder?->number ?? '',
            'warranty_covered' => false,
            'source' => $wo->source,
            'utm_campaign' => $wo->utm_campaign,
        ];
    }

    public static function invoiceLine(InvoiceLine $l): array
    {
        return [
            'id' => $l->id,
            'invoice' => $l->invoice_id,
            'description' => $l->description,
            'quantity' => Money::fmt($l->quantity),
            'unit_price' => Money::fmt($l->unit_price),
            'total' => $l->total,
        ];
    }

    public static function invoicePayment(InvoicePayment $p): array
    {
        return [
            'id' => $p->id,
            'amount' => Money::fmt($p->amount),
            'method' => $p->method,
            'paid_at' => $p->paid_at?->toIso8601String(),
            'note' => $p->note,
            'reversal_of' => $p->reversal_of_id,
            'reversed' => $p->reversed,
            'created_at' => $p->created_at?->toIso8601String(),
        ];
    }

    public static function invoice(Invoice $inv): array
    {
        return [
            'id' => $inv->id,
            'number' => $inv->number,
            'public_token' => $inv->public_token,
            'work_order' => $inv->work_order_id,
            'work_order_number' => $inv->workOrder?->number ?? '',
            'customer' => $inv->customer_id,
            'customer_name' => $inv->customer?->name,
            'customer_phone' => $inv->customer?->phone,
            'vehicle' => $inv->vehicle_id,
            'vehicle_label' => $inv->vehicle?->label ?? '',
            'issued_at' => $inv->issued_at?->format('Y-m-d'),
            'due_at' => $inv->due_at?->format('Y-m-d'),
            'status' => $inv->status,
            'status_label' => Invoice::STATUS_LABELS[$inv->status] ?? $inv->status,
            'tax_rate' => Money::fmt($inv->tax_rate),
            'discount' => Money::fmt($inv->discount),
            'amount_paid' => Money::fmt($inv->amount_paid),
            'notes' => $inv->notes,
            'quotation' => null,
            'quotation_label' => '',
            'lines' => $inv->lines()->get()->map(fn ($l) => self::invoiceLine($l))->values(),
            'payments' => $inv->payments()->get()->map(fn ($p) => self::invoicePayment($p))->values(),
            'subtotal' => $inv->subtotal,
            'tax_amount' => $inv->tax_amount,
            'total' => $inv->total,
            'balance' => $inv->balance,
            'created_at' => $inv->created_at?->toIso8601String(),
            'source' => $inv->source,
            'utm_campaign' => $inv->utm_campaign,
        ];
    }

    public static function customer(Customer $c): array
    {
        $vehicles = $c->vehicles()->get()->map(fn ($v) => self::vehicle($v))->values();

        return [
            'id' => $c->id,
            'name' => $c->name,
            'phone' => $c->phone,
            'phone_kind' => PhoneNumber::kind($c->phone),
            'phone_needs_review' => (bool) $c->phone_needs_review,
            'notes' => $c->notes,
            'is_favorite' => (bool) $c->is_favorite,
            'created_at' => $c->created_at?->toIso8601String(),
            'vehicles' => $vehicles,
            'vehicle_count' => $vehicles->count(),
        ];
    }

    public static function booking(Booking $b, bool $admin = false): array
    {
        $data = [
            'id' => $b->id,
            'service' => $b->service_id,
            'service_name_ar' => $b->service?->name_ar,
            'service_name_en' => $b->service?->name_en,
            'customer_name' => $b->customer_name,
            'phone' => $b->phone,
            'car_type' => $b->car_type,
            'car_model' => $b->car_model,
            'plate_number' => $b->plate_number,
            'vehicle' => $b->vehicle_id,
            'vehicle_label' => $b->vehicle_label,
            'notes' => $b->notes,
            'preferred_date' => $b->preferred_date?->format('Y-m-d'),
            'preferred_time' => $b->preferred_time_formatted,
            'status' => $b->status,
            'source' => $b->source,
            'utm_medium' => $b->utm_medium,
            'utm_campaign' => $b->utm_campaign,
            'created_at' => $b->created_at?->toIso8601String(),
        ];
        if ($admin) {
            $data['work_order_id'] = $b->workOrder?->id;
            $data['work_order_number'] = $b->workOrder?->number;
        }

        return $data;
    }
}
