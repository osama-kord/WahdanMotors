import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import DateSelect from '../components/DateSelect'
import { formatDate, formatDateTime, dateSelectLabels } from '../utils/dates'
import { Bidi } from '../utils/bidi'

const T = {
  ar: {
    subtitle: 'سجل للقراءة فقط بكل حاجة حصلت: مين عمل إيه، وإمتى، وإيه اللي اتغير (قبل وبعد).',
    fromSite: 'من الموقع',
    user: 'المستخدم',
    allUsers: 'كل المستخدمين',
    type: 'النوع',
    allTypes: 'كل الأنواع',
    dateFrom: 'من تاريخ',
    dateTo: 'لحد تاريخ',
    loading: 'بنحمّل السجل...',
    error: 'حصلت مشكلة، جرّب تاني',
    none: 'مفيش حركات مسجلة بالفلاتر دي',
    totalCount: (n) => `${n} حركة`,
    before: 'قبل',
    after: 'بعد',
    stock_qty: 'الرصيد',
    status: 'الحالة',
    amount_paid: 'المدفوع',
    payment: 'الدفعة',
    quantity: 'الكمية',
    reason: 'السبب',
    kind: 'النوع',
    decision: 'القرار',
    via: 'الطريقة',
    note: 'ملاحظة',
    decided_at: 'تاريخ القرار',
    work_order: 'أمر الشغل',
    work_order_created: 'اتعمل أمر شغل جديد',
    lines: 'عدد البنود',
    version: 'النسخة',
    from: 'من',
    total: 'الإجمالي',
    customer: 'العميل',
    stage: 'نوع الفحص',
    items: 'عدد البنود',
    first_share: 'أول مشاركة',
    added: 'صورة اتضافت (رقم)',
    removed: 'صورة اتحذفت (رقم)',
    item: 'البند',
    shared: 'كان متشارك',
    ok: 'سليم',
    follow_up: 'متابعة',
    repair: 'إصلاح',
    unchecked: 'لسه',
    // حقول البيانات الأساسية والموقع
    name: 'الاسم', phone: 'الموبايل', notes: 'ملاحظات', price: 'السعر', old_price: 'السعر القديم',
    name_ar: 'الاسم', name_en: 'الاسم (إنجليزي)', title_ar: 'العنوان', title_en: 'العنوان (إنجليزي)',
    description_ar: 'الوصف', description_en: 'الوصف (إنجليزي)', description: 'الوصف', is_active: 'ظاهر',
    sale_price: 'سعر البيع', cost_price: 'سعر الشراء', reorder_level: 'حد الطلب', code: 'الكود', unit: 'الوحدة',
    complaint: 'الشكوى', diagnosis: 'التشخيص', technician: 'الفني', mileage_in: 'العداد', discount: 'الخصم',
    tax_rate: 'الضريبة', unit_price: 'سعر الوحدة', service: 'الخدمة', date: 'التاريخ', time: 'الوقت',
    photos: 'الصور', source: 'المصدر', booking: 'رقم الحجز', make: 'الماركة', model: 'الموديل', year: 'السنة',
    plate_number: 'النمرة', color: 'اللون', mileage: 'العداد', address_ar: 'العنوان', whatsapp: 'واتساب',
    mobile: 'الموبايل', hours: 'مواعيد العمل', max_per_slot: 'عربيات في الميعاد', daily_capacity: 'عربيات في اليوم',
    slot_minutes: 'مدة الميعاد', duration_minutes: 'المدة (دقيقة)', starts_on: 'يبدأ', ends_on: 'ينتهي', method: 'الطريقة',
    issued_at: 'تاريخ الإصدار', due_at: 'تاريخ الاستحقاق', customer_id: 'العميل', vehicle_id: 'العربية', image: 'الصورة',
    next_maintenance_date: 'ميعاد الصيانة الجاية', last_service_mileage: 'عداد آخر صيانة', service_interval_months: 'الصيانة كل (شهر)', service_interval_km: 'الصيانة كل (كم)', vin: 'رقم الشاسيه',
  },
  en: {
    subtitle: 'Read-only log of everything: who did what, when, and what changed (before and after).',
    fromSite: 'Website',
    user: 'User',
    allUsers: 'All users',
    type: 'Type',
    allTypes: 'All types',
    dateFrom: 'From date',
    dateTo: 'To date',
    loading: 'Loading log...',
    error: 'Something went wrong, try again',
    none: 'No entries match these filters',
    totalCount: (n) => `${n} entries`,
    before: 'Before',
    after: 'After',
    stock_qty: 'Stock',
    status: 'Status',
    amount_paid: 'Paid',
    payment: 'Payment',
    quantity: 'Qty',
    reason: 'Reason',
    kind: 'Kind',
    decision: 'Decision',
    via: 'Via',
    note: 'Note',
    decided_at: 'Decided on',
    work_order: 'Work order',
    work_order_created: 'New work order created',
    lines: 'Lines',
    version: 'Version',
    from: 'From',
    total: 'Total',
    customer: 'Customer',
    stage: 'Inspection type',
    items: 'Items',
    first_share: 'First share',
    added: 'Photo added (id)',
    removed: 'Photo removed (id)',
    item: 'Item',
    shared: 'Was shared',
    ok: 'Sound',
    follow_up: 'Follow-up',
    repair: 'Repair',
    unchecked: 'Not yet',
  },
}

const ACTIONS_EN = {
  payment_create: 'Payment recorded',
  work_order_status: 'Work order status changed',
  stock_change: 'Stock changed',
  delete: 'Deleted',
  payment_reverse: 'Payment reversed',
  booking_status: 'Booking status changed',
  quotation_create: 'Quotation created',
  quotation_send: 'Quotation sent',
  quotation_decision: 'Customer decision on a quotation line',
  quotation_revise: 'New quotation version',
  quotation_apply: 'Quotation lines applied to a work order',
  inspection_create: 'Inspection started',
  inspection_complete: 'Inspection completed',
  inspection_reopen: 'Inspection reopened',
  inspection_share: 'Inspection report shared',
  inspection_photo: 'Inspection photo',
  technician_save: 'Technician added or edited',
  task_create: 'Task created',
  task_assign: 'Task assigned',
  task_status: 'Task status changed',
  quality_review: 'Quality review',
  expense_save: 'Expense recorded or edited',
  supplier_save: 'Supplier added or edited',
  purchase_save: 'Purchase invoice',
  purchase_receive: 'Purchase invoice received',
  supplier_payment: 'Supplier payment',
  supplier_return: 'Supplier return',
  warranty_create: 'Warranty started',
  warranty_update: 'Warranty edited',
  warranty_link: 'Complaint linked to an earlier work order',
  warranty_claim: 'Warranty claim',
  warranty_decision: 'Warranty claim decision',
  addon_toggle: 'Add-on switched on or off',
  account_update: 'Login details changed',
  user_create: 'User added',
  user_update: 'User or permissions edited',
  user_delete: 'User deleted',
  recovery_issue: 'Recovery code issued',
  recovery_reset: 'Password reset with a recovery code',
  email_reset: 'Password reset with an email code',
  recovery_failed: 'Wrong recovery code',
  recovery_lock: 'Locked after wrong recovery codes',
  booking_create: 'New booking',
  work_order_create: 'Work order opened',
  work_order_edit: 'Work order edited',
  work_order_item: 'Line added to a work order',
  work_order_photo: 'Work order photo',
  invoice_create: 'Invoice created',
  invoice_status: 'Invoice status changed',
  invoice_edit: 'Invoice edited',
  customer_save: 'Customer added or edited',
  vehicle_save: 'Vehicle added or edited',
  part_save: 'Part added or edited',
  service_save: 'Service or price added or edited',
  site_update: 'Website edited',
  settings_update: 'Settings changed',
  login: 'Signed in',
  backup_download: 'Backup downloaded',
  system_migrate: 'Database updated',
}

export default function AuditPanel({ initialFrom = '', initialTo = '' }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const [filters, setFilters] = useState({ user: '', action: '', from: initialFrom, to: initialTo })
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading')

  useEffect(() => {
    setState('loading')
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
    api
      .get('/admin/audit-log/', { params })
      .then((res) => {
        setData(res.data)
        setState('ready')
      })
      .catch(() => setState('error'))
  }, [filters])

  const set = (k) => (e) => setFilters((f) => ({ ...f, [k]: e.target.value }))
  const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900'
  const VALUES = {
    ar: { draft: 'مسودة', sent: 'مرسلة', paid: 'مدفوعة', void: 'ملغية', open: 'مفتوح', in_progress: 'جاري الشغل',
      done: 'خلصت', delivered: 'اتسلّمت', cancelled: 'ملغي', pending: 'جديد', confirmed: 'مؤكد', completed: 'اتنفّذ',
      true: 'أيوه', false: 'لأ', approved: 'موافق', rejected: 'مرفوض', partial: 'معتمدة جزئيًا',
      link: 'من لينك العميل', intake: 'استلام العربية', diagnosis: 'فحص وتشخيص', handover: 'تسليم العربية', phone: 'تليفون', in_person: 'شخصيًا', whatsapp: 'واتساب',
      in: 'إضافة', out: 'صرف', adjust: 'جرد' },
    en: { true: 'Yes', false: 'No', in_person: 'In person', link: 'Customer link', pass: 'Passed', fail: 'Failed', in: 'Added', out: 'Taken out', adjust: 'Stock count' },
  }
  const val = (v) => {
    if (v === null || v === undefined || v === '') return '—'
    // قيم متداخلة (زي بنود الفاتورة أو نصوص الصفحة): بتتكتب كلام بدل [object Object]
    if (Array.isArray(v)) return v.map(val).join('، ')
    if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${L[k] || k}: ${val(x)}`).join('، ')
    return VALUES[isAr ? 'ar' : 'en'][String(v)] || String(v)
  }
  const show = (obj) =>
    Object.entries(obj || {})
      .map(([k, v]) => `${L[k] || k}: ${k === 'decision' && v === 'pending' ? (isAr ? 'في الانتظار' : 'Waiting') : k === 'decided_at' && v ? formatDate(v, isAr) : val(v)}`)
      .join(' · ')

  return (
    <div dir={isAr ? 'rtl' : 'ltr'}>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {L.user}
          <select className={field} value={filters.user} onChange={set('user')}>
            <option value="">{L.allUsers}</option>
            {(data?.users || []).map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-500 dark:text-slate-400">
          {L.type}
          <select className={field} value={filters.action} onChange={set('action')}>
            <option value="">{L.allTypes}</option>
            {(data?.actions || []).map((a) => (
              <option key={a.value} value={a.value}>{isAr ? a.label : ACTIONS_EN[a.value] || a.label}</option>
            ))}
          </select>
        </label>
        <label className="col-span-2 text-xs font-bold text-slate-500 lg:col-span-1 dark:text-slate-400">
          {L.dateFrom}
          <DateSelect className="mt-1" value={filters.from} onChange={(v) => setFilters((f) => ({ ...f, from: v }))} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
        <label className="col-span-2 text-xs font-bold text-slate-500 lg:col-span-1 dark:text-slate-400">
          {L.dateTo}
          <DateSelect className="mt-1" value={filters.to} onChange={(v) => setFilters((f) => ({ ...f, to: v }))} isAr={isAr} labels={dateSelectLabels(isAr)} minYear={new Date().getFullYear() - 3} maxYear={new Date().getFullYear() + 1} />
        </label>
      </div>

      {state === 'loading' && <p className="mt-6 text-sm text-slate-500 dark:text-slate-400">{L.loading}</p>}
      {state === 'error' && <p className="mt-6 text-sm text-red-700 dark:text-red-400">{L.error}</p>}
      {state === 'ready' && (
        <div className="mt-4">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{L.totalCount(data.count)}</p>
          {data.results.length === 0 && <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">{L.none}</p>}
          <div className="mt-2 space-y-2">
            {data.results.map((r) => (
              <div key={r.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm [overflow-wrap:anywhere] dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <b>{isAr ? r.action_label : ACTIONS_EN[r.action] || r.action_label}</b>
                  <span className="whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                    {formatDateTime(r.created_at, isAr)}
                  </span>
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  {r.username || L.fromSite || 'Website'} · <Bidi text={r.object_label} />
                </p>
                {r.before && Object.keys(r.before).length > 0 && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{L.before}: {show(r.before)}</p>}
                {r.after && Object.keys(r.after).length > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">{L.after}: {show(r.after)}</p>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
