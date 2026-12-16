import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { apiErrorMessage } from '../utils/apiErrors'
import { prepareImage } from '../utils/imageUpload'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'
import { showToast } from '../components/Toast'
import { formatDate } from '../utils/dates'
import { VehicleTag } from '../components/Plate'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'
const btn = 'min-h-10 rounded-lg border border-slate-300 px-3 text-xs font-bold dark:border-slate-700'
const btnDark = 'min-h-10 rounded-xl bg-plate-700 px-4 text-xs font-bold text-white dark:bg-band dark:text-slate-950'

const SYSTEMS = {
  engine: ['المحرك', 'Engine'], gearbox: ['الفتيس', 'Gearbox'], suspension: ['العفشة', 'Suspension'],
  brakes: ['الفرامل', 'Brakes'], electrical: ['الكهرباء', 'Electrical'], ac: ['التكييف', 'A/C'],
  tyres: ['الكاوتش', 'Tyres'], body: ['الهيكل والزجاج', 'Body and glass'], other: ['أخرى', 'Other'],
}
const T = {
  ar: {
    subtitle: 'فحص العربية: قايمة حسب نوعها، حالة كل بند وخطورته، صور وملاحظات، وتقرير يتشارك مع العميل. وبنوثق حالة العربية عند الاستلام والتسليم.',
    newIns: 'فحص جديد', templates: 'قوائم الفحص', customer: 'العميل', pickCustomer: 'اختار العميل', vehicle: 'العربية',
    pickVehicle: 'اختار العربية', stage: 'نوع الفحص', workOrder: 'أمر الشغل (اختياري)', none: 'من غير',
    create: 'ابدأ الفحص', cancel: 'إلغاء', all: 'الكل', empty: 'مفيش فحوصات', error: 'حصلت مشكلة، جرّب تاني',
    stages: { intake: 'استلام العربية', diagnosis: 'فحص وتشخيص', handover: 'تسليم العربية' },
    statuses: { draft: 'جاري الفحص', completed: 'مكتمل' },
    cond: { unchecked: 'لسه', ok: 'سليم', follow_up: 'متابعة', repair: 'إصلاح' },
    sev: { '': 'الخطورة', low: 'بسيطة', medium: 'متوسطة', high: 'عالية', critical: 'خطر' },
    notes: 'ملاحظات', addPhoto: 'صورة', photoCaption: 'وصف الصورة (اختياري)', removePhoto: 'حذف الصورة',
    general: 'حالة العربية', mileage: 'العداد (كم)', fuel: 'البنزين', warning: 'لمبات التحذير', exterior: 'حالة الهيكل الخارجي (خدوش، صدمات)',
    belongings: 'متعلقات في العربية', summary: 'ملخص للعميل', inspector: 'الفاحص', save: 'حفظ البيانات',
    saved: 'اتحفظ', fuels: { '': 'مش محدد', empty: 'فاضي', quarter: 'ربع', half: 'نص', three_quarters: 'ثلاث أرباع', full: 'فل' },
    generalPhotos: 'صور عامة (حالة العربية)', addItem: 'إضافة بند', itemName: 'اسم البند',
    complete: 'إنهاء الفحص', completeHelp: 'بعد الإنهاء الفحص بيتقفل ومحدش يقدر يعدّل فيه غير المدير.',
    reopen: 'إعادة فتح (مدير)', reopenConfirm: 'هيتفتح الفحص تاني ولينك العميل هيتقفل لحد ما تشاركه من جديد. كمّل؟',
    share: 'تعليم كمتشارك', whatsapp: 'إرسال واتساب', copyLink: 'نسخ لينك التقرير', openReport: 'فتح التقرير',
    copied: 'اللينك اتنسخ', noPhone: 'العميل مالوش رقم تليفون', shareMsg: 'تقرير فحص عربيتك من وهدان موتورز',
    delete: 'حذف', deleteConfirm: 'حذف الفحص نهائي ومتسجل في سجل المراجعة. كمّل؟', deleteItem: 'حذف البند',
    counts: (c) => `سليم ${c.ok} · متابعة ${c.follow_up} · إصلاح ${c.repair}` + (c.unchecked ? ` · لسه ${c.unchecked}` : ''),
    sharedOn: 'اتشارك', defaults: 'تحميل القوائم الافتراضية', defaultsDone: (n) => `اتضاف ${n} قوايم`,
    newTemplate: 'قايمة جديدة', tplName: 'اسم القايمة', vtype: 'نوع العربية', anyType: 'أي نوع',
    types: { passenger: 'ملاكي', suv: 'دفع رباعي / SUV', pickup: 'نقل / ربع نقل', van: 'ميكروباص / فان', motorcycle: 'موتوسيكل' },
    active: 'شغال', back: 'رجوع للفحوصات', adminOnly: 'تعديل القوائم للمدير بس',
    noItems: 'الفحص ده لسه من غير بنود. ضيف بند من تحت، أو حمّل القوائم الافتراضية من «قوائم الفحص» وابدأ فحص جديد عشان ياخد القايمة كلها.',
  },
  en: {
    subtitle: 'Vehicle inspection: a checklist per vehicle type, a condition and severity per item, photos and notes, a report you can share with the customer, and a record of the car at intake and handover.',
    newIns: 'New inspection', templates: 'Checklists', customer: 'Customer', pickCustomer: 'Pick customer', vehicle: 'Vehicle',
    pickVehicle: 'Pick vehicle', stage: 'Inspection type', workOrder: 'Work order (optional)', none: 'None',
    create: 'Start inspection', cancel: 'Cancel', all: 'All', empty: 'No inspections', error: 'Something went wrong, try again',
    stages: { intake: 'Intake', diagnosis: 'Inspection and diagnosis', handover: 'Handover' },
    statuses: { draft: 'In progress', completed: 'Completed' },
    cond: { unchecked: 'Not yet', ok: 'Sound', follow_up: 'Follow-up', repair: 'Repair' },
    sev: { '': 'Severity', low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' },
    notes: 'Notes', addPhoto: 'Photo', photoCaption: 'Photo caption (optional)', removePhoto: 'Remove photo',
    general: 'Vehicle condition', mileage: 'Mileage (km)', fuel: 'Fuel', warning: 'Warning lights', exterior: 'Exterior condition (scratches, dents)',
    belongings: 'Belongings in the car', summary: 'Summary for the customer', inspector: 'Inspector', save: 'Save details',
    saved: 'Saved', fuels: { '': 'Not set', empty: 'Empty', quarter: 'Quarter', half: 'Half', three_quarters: 'Three quarters', full: 'Full' },
    generalPhotos: 'General photos (vehicle condition)', addItem: 'Add item', itemName: 'Item name',
    complete: 'Complete inspection', completeHelp: 'Once completed the inspection is locked and only the admin can edit it.',
    reopen: 'Reopen (admin)', reopenConfirm: 'The inspection reopens and the customer link closes until you share it again. Continue?',
    share: 'Mark as shared', whatsapp: 'Send on WhatsApp', copyLink: 'Copy report link', openReport: 'Open report',
    copied: 'Link copied', noPhone: 'Customer has no phone number', shareMsg: 'Your vehicle inspection report from Wahdan Motors',
    delete: 'Delete', deleteConfirm: 'Delete this inspection permanently (recorded in the audit log). Continue?', deleteItem: 'Delete item',
    counts: (c) => `Sound ${c.ok} · Follow-up ${c.follow_up} · Repair ${c.repair}` + (c.unchecked ? ` · Not yet ${c.unchecked}` : ''),
    sharedOn: 'Shared', defaults: 'Load default checklists', defaultsDone: (n) => `${n} checklists added`,
    newTemplate: 'New checklist', tplName: 'Checklist name', vtype: 'Vehicle type', anyType: 'Any type',
    types: { passenger: 'Passenger car', suv: 'SUV', pickup: 'Pickup / truck', van: 'Van / minibus', motorcycle: 'Motorcycle' },
    active: 'Active', back: 'Back to inspections', adminOnly: 'Only the admin edits checklists',
    noItems: 'This inspection has no items yet. Add one below, or load the default checklists from "Checklists" and start a new inspection to get the full list.',
  },
}
const CONDITIONS = ['ok', 'follow_up', 'repair']
const condStyle = {
  ok: 'bg-emerald-600 text-white',
  follow_up: 'bg-amber-400 text-slate-950',
  repair: 'bg-red-600 text-white',
}
const badgeStyle = {
  ok: 'bg-emerald-100 text-emerald-800',
  follow_up: 'bg-amber-100 text-amber-900',
  repair: 'bg-red-100 text-red-800',
  unchecked: 'bg-slate-100 text-slate-600',
}

function Photos({ photos, onRemove, locked, L }) {
  if (!photos?.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {photos.map((p) => (
        <div key={p.id} className="relative">
          <a href={p.url} target="_blank" rel="noreferrer">
            <img src={p.thumb_url} alt={p.caption || ''} className="h-16 w-24 rounded-lg object-cover" />
          </a>
          {p.caption && <p className="max-w-24 truncate text-[10px] text-slate-500">{p.caption}</p>}
          {!locked && (
            <button type="button" aria-label={L.removePhoto} onClick={() => onRemove(p)} className="absolute -top-1 -end-1 h-5 w-5 rounded-full bg-red-600 text-xs font-bold text-white">×</button>
          )}
        </div>
      ))}
    </div>
  )
}

export default function InspectionsPanel({ onOpenWorkOrder }) {
  const { i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']
  const sysName = (k) => SYSTEMS[k]?.[isAr ? 0 : 1] || k
  const [list, setList] = useState([])
  const [state, setState] = useState('loading')
  const [stage, setStage] = useState('')
  const [selected, setSelected] = useState(null)
  const [customers, setCustomers] = useState([])
  const [vehicles, setVehicles] = useState([])
  const [orders, setOrders] = useState([])
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ customer: '', vehicle: '', stage: 'diagnosis', work_order: '' })
  const setNotice = (m, type = 'error') => { if (m) showToast(m, type) } // toast, not an inline line
  const [details, setDetails] = useState({})
  const [newItem, setNewItem] = useState({ system: 'other', name: '' })
  const [view, setView] = useState('list')
  const [tpls, setTpls] = useState([])
  const [tplForm, setTplForm] = useState({ name: '', vehicle_type: '' })
  const [tplItem, setTplItem] = useState({})
  const fileRef = useRef(null)
  const photoTarget = useRef({ item: null })

  const load = useCallback(() => {
    setState('loading')
    api.get(`/admin/inspections/${stage ? `?stage=${stage}` : ''}`)
      .then((r) => { setList(r.data); setState('ready') })
      .catch(() => setState('error'))
  }, [stage])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    api.get('/admin/customers/').then((r) => setCustomers(r.data)).catch(() => {})
  }, [])
  useEffect(() => {
    if (!form.customer) { setVehicles([]); setOrders([]); return }
    api.get(`/admin/vehicles/?customer=${form.customer}`).then((r) => setVehicles(r.data)).catch(() => {})
    api.get('/admin/work-orders/').then((r) => {
      const rows = r.data.results || r.data
      setOrders(rows.filter((o) => String(o.customer) === String(form.customer) && !['delivered', 'cancelled'].includes(o.status)))
    }).catch(() => {})
  }, [form.customer])

  const fail = (err) => setNotice(apiErrorMessage(err, L.error))
  const setSel = (data) => {
    setSelected(data)
    setDetails({
      mileage: data.mileage ?? '', fuel_level: data.fuel_level || '', warning_lights: data.warning_lights || '',
      exterior_notes: data.exterior_notes || '', belongings: data.belongings || '', summary: data.summary || '',
      inspector: data.inspector || '',
    })
  }
  const refresh = (id = selected?.id) => {
    if (id) api.get(`/admin/inspections/${id}/`).then((r) => setSel(r.data)).catch(() => {})
    load()
  }
  const open = (row) => {
    setNotice('')
    if (selected?.id === row.id) { setSelected(null); return }
    api.get(`/admin/inspections/${row.id}/`).then((r) => setSel(r.data)).catch(() => {})
  }
  const act = async (fn) => {
    setNotice('')
    try { await fn() } catch (err) { fail(err) }
  }
  const create = (e) => {
    e.preventDefault()
    act(async () => {
      const body = { vehicle: form.vehicle, stage: form.stage }
      if (form.work_order) body.work_order = form.work_order
      const r = await api.post('/admin/inspections/', body)
      setShowForm(false)
      setSel(r.data)
      load()
    })
  }
  const locked = selected?.status === 'completed'
  const saveDetails = () =>
    act(async () => {
      const r = await api.patch(`/admin/inspections/${selected.id}/`, { ...details, mileage: details.mileage === '' ? null : Number(details.mileage) })
      setSel(r.data)
      setNotice(L.saved, 'success')
      load()
    })
  const setItem = (item, patch) =>
    act(async () => {
      await api.patch(`/admin/inspections/${selected.id}/items/${item.id}/`, patch)
      refresh()
    })
  const addItem = (e) => {
    e.preventDefault()
    act(async () => {
      await api.post(`/admin/inspections/${selected.id}/items/`, newItem)
      setNewItem({ system: newItem.system, name: '' })
      refresh()
    })
  }
  const delItem = (item) => act(async () => { await api.delete(`/admin/inspections/${selected.id}/items/${item.id}/`); refresh() })
  const pickPhoto = (item) => { photoTarget.current = { item }; fileRef.current?.click() }
  const onFile = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    act(async () => {
      const fd = new FormData()
      fd.append('image', await prepareImage(file))
      if (photoTarget.current.item) fd.append('item', photoTarget.current.item.id)
      await api.post(`/admin/inspections/${selected.id}/photos/`, fd)
      refresh()
    })
  }
  const delPhoto = (p) => act(async () => { await api.delete(`/admin/inspections/${selected.id}/photos/${p.id}/`); refresh() })
  const complete = () => act(async () => { const r = await api.post(`/admin/inspections/${selected.id}/complete/`); setSel(r.data); load() })
  const reopen = () =>
    act(async () => {
      if (!await askConfirm(L.reopenConfirm)) return
      const r = await api.post(`/admin/inspections/${selected.id}/reopen/`)
      setSel(r.data)
      load()
    })
  const remove = () =>
    act(async () => {
      if (!await askConfirm(L.deleteConfirm)) return
      await api.delete(`/admin/inspections/${selected.id}/`)
      setSelected(null)
      load()
    })
  const link = (i) => `${window.location.origin}/inspection/${i.public_token}`
  const whatsapp = () =>
    act(async () => {
      const r = await api.post(`/admin/inspections/${selected.id}/share/`)
      setSel(r.data)
      load()
      const digits = String(r.data.customer_phone || '').replace(/\D/g, '')
      if (!digits) return setNotice(L.noPhone)
      const intl = digits.startsWith('0') ? `20${digits.slice(1)}` : digits
      window.open(`https://wa.me/${intl}?text=${encodeURIComponent(`${L.shareMsg} (${r.data.number})\n${link(r.data)}`)}`, '_blank', 'noopener')
    })
  const copy = () =>
    act(async () => {
      const r = await api.post(`/admin/inspections/${selected.id}/share/`)
      setSel(r.data)
      load()
      try { await navigator.clipboard.writeText(link(r.data)); setNotice(L.copied, 'success') } catch { setNotice(link(r.data)) }
    })

  // ---- قوائم الفحص
  const loadTpls = useCallback(() => api.get('/admin/inspection-templates/').then((r) => setTpls(r.data)).catch(() => setNotice(L.error)), [L.error])
  useEffect(() => { if (view === 'templates') loadTpls() }, [view, loadTpls])
  const seed = () => act(async () => { const r = await api.post('/admin/inspection-templates/seed-defaults/'); setNotice(L.defaultsDone(r.data.created), 'success'); loadTpls() })
  const addTpl = (e) => { e.preventDefault(); act(async () => { await api.post('/admin/inspection-templates/', tplForm); setTplForm({ name: '', vehicle_type: '' }); loadTpls() }) }
  const addTplItem = (t) => act(async () => {
    const f = tplItem[t.id] || {}
    await api.post(`/admin/inspection-templates/${t.id}/items/`, { system: f.system || 'other', name: f.name || '' })
    setTplItem({ ...tplItem, [t.id]: { system: f.system || 'other', name: '' } })
    loadTpls()
  })
  const toggleTplItem = (t, it) => act(async () => { await api.patch(`/admin/inspection-templates/${t.id}/items/${it.id}/`, { is_active: !it.is_active }); loadTpls() })
  const delTplItem = (t, it) => act(async () => { await api.delete(`/admin/inspection-templates/${t.id}/items/${it.id}/`); loadTpls() })
  const toggleTpl = (t) => act(async () => { await api.patch(`/admin/inspection-templates/${t.id}/`, { is_active: !t.is_active }); loadTpls() })

  if (view === 'templates') {
    return (
      <section>
        <div className="flex flex-wrap items-center gap-2">
          <button className={btn} onClick={() => { setView('list'); setNotice('') }}>{L.back}</button>
          <button className={btnDark} onClick={seed}>{L.defaults}</button>
        </div>
        <p className="mt-2 text-xs text-slate-500">{L.adminOnly}</p>
        <form onSubmit={addTpl} className="mt-3 flex flex-wrap gap-2">
          <input className={`${inputClass} sm:w-64`} placeholder={L.tplName} value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} />
          <select className={`${inputClass} sm:w-48`} aria-label={L.vtype} value={tplForm.vehicle_type} onChange={(e) => setTplForm({ ...tplForm, vehicle_type: e.target.value })}>
            <option value="">{L.anyType}</option>
            {Object.entries(L.types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <FormActions className="w-full"><button className={btnDark} type="submit">{L.newTemplate}</button></FormActions>
        </form>
        <div className="mt-4 grid gap-3">
          {tpls.map((t) => (
            <details key={t.id} className="rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900">
              <summary className="cursor-pointer text-sm font-bold">
                {t.name} · {t.vehicle_type ? L.types[t.vehicle_type] : L.anyType} · {t.items.length}
                {!t.is_active && <span className="ms-2 text-xs text-slate-400">({isAr ? 'موقوفة' : 'inactive'})</span>}
              </summary>
              <button className={`${btn} mt-2`} onClick={() => toggleTpl(t)}>{t.is_active ? (isAr ? 'إيقاف القايمة' : 'Deactivate') : (isAr ? 'تشغيل القايمة' : 'Activate')}</button>
              <ul className="mt-2 grid gap-1 text-sm">
                {t.items.map((it) => (
                  <li key={it.id} className="flex items-center gap-2">
                    <span className="w-24 text-xs text-slate-500">{sysName(it.system)}</span>
                    <span className={`flex-1 ${it.is_active ? '' : 'text-slate-400 line-through'}`}>{it.name}</span>
                    <button className="text-xs underline" onClick={() => toggleTplItem(t, it)}>{it.is_active ? (isAr ? 'إيقاف' : 'Off') : (isAr ? 'تشغيل' : 'On')}</button>
                    <button className="text-xs text-red-600 underline" onClick={() => delTplItem(t, it)}>{L.deleteItem}</button>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap gap-2">
                <select className={`${inputClass} sm:w-40`} value={tplItem[t.id]?.system || 'other'} onChange={(e) => setTplItem({ ...tplItem, [t.id]: { ...tplItem[t.id], system: e.target.value } })}>
                  {Object.keys(SYSTEMS).map((k) => <option key={k} value={k}>{sysName(k)}</option>)}
                </select>
                <input className={`${inputClass} sm:w-64`} placeholder={L.itemName} value={tplItem[t.id]?.name || ''} onChange={(e) => setTplItem({ ...tplItem, [t.id]: { ...tplItem[t.id], name: e.target.value } })} />
                <button className={btn} onClick={() => addTplItem(t)}>{L.addItem}</button>
              </div>
            </details>
          ))}
        </div>
      </section>
    )
  }

  const groups = selected ? Object.keys(SYSTEMS).map((k) => [k, selected.items.filter((i) => i.system === k)]).filter(([, items]) => items.length) : []

  return (
    <section>
      <p className="text-sm text-slate-600 dark:text-slate-400">{L.subtitle}</p>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" data-testid="inspection-file" onChange={onFile} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button onClick={() => setStage('')} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${!stage ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 dark:border-slate-700'}`}>{L.all}</button>
        {Object.entries(L.stages).map(([k, v]) => (
          <button key={k} onClick={() => setStage(k)} className={`min-h-10 rounded-lg px-3 text-xs font-bold ${stage === k ? 'bg-plate-700 text-white dark:bg-band dark:text-slate-950' : 'border border-slate-300 dark:border-slate-700'}`}>{v}</button>
        ))}
        <button className={`${btn} ms-auto`} onClick={() => setView('templates')}>{L.templates}</button>
        <button onClick={() => { setShowForm(true); setNotice('') }} className="min-h-10 rounded-lg bg-signal-500 px-4 text-xs font-bold text-white hover:bg-signal-600">{L.newIns}</button>
      </div>

      <Drawer
        open={showForm}
        onClose={() => setShowForm(false)}
        title={L.newIns}
        onSubmit={create}
        footer={
          <>
            <button type="submit" className={drawerBtn.primary}>{L.create}</button>
            <button type="button" onClick={() => setShowForm(false)} className={drawerBtn.secondary}>{L.cancel}</button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={L.customer}>
            <select className={fieldClass} value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value, vehicle: '', work_order: '' })}>
              <option value="">{L.pickCustomer}</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={L.vehicle} required>
            <select required className={fieldClass} value={form.vehicle} onChange={(e) => setForm({ ...form, vehicle: e.target.value })}>
              <option value="">{L.pickVehicle}</option>
              {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          </Field>
          <Field label={L.stage}>
            <select className={fieldClass} value={form.stage} onChange={(e) => setForm({ ...form, stage: e.target.value })}>
              {Object.entries(L.stages).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label={L.workOrder}>
            <select className={fieldClass} value={form.work_order} onChange={(e) => setForm({ ...form, work_order: e.target.value })}>
              <option value="">{L.none}</option>
              {orders.map((o) => <option key={o.id} value={o.id}>{o.number}</option>)}
            </select>
          </Field>
        </div>
      </Drawer>
      {state === 'loading' && <p className="mt-6 text-sm text-slate-500">...</p>}
      {state === 'error' && <p className="mt-6 text-sm text-red-700">{L.error}</p>}
      {state === 'ready' && list.length === 0 && <p className="mt-6 text-sm text-slate-500">{L.empty}</p>}

      <div className="mt-4 grid gap-3">
        {list.map((row) => (
          <div key={row.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <button onClick={() => open(row)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 p-3 text-start">
              <span className="font-extrabold">{row.number}</span>
              <span className="text-xs font-bold text-slate-500">{L.stages[row.stage]}</span>
              <span className="text-sm">{row.customer_name}</span>
              <VehicleTag label={row.vehicle_label} plate={row.vehicle_plate} className="text-sm" />
              {row.work_order_number && <span className="text-xs text-slate-500">{row.work_order_number}</span>}
              <span className="text-xs text-slate-500">{L.counts(row.counts)}</span>
              <span className={`ms-auto rounded-full px-2 py-0.5 text-xs font-bold ${row.status === 'completed' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{L.statuses[row.status]}</span>
            </button>
            {selected?.id === row.id && (
              <div className="border-t border-slate-200 p-3 dark:border-slate-800">
                {selected.work_order && onOpenWorkOrder && (
                  <button className="mb-2 text-xs font-bold text-plate-700 underline" onClick={() => onOpenWorkOrder(selected.work_order)}>{L.workOrder.split(' ')[0]} {selected.work_order_number}</button>
                )}
                <h3 className="text-sm font-extrabold">{L.general}</h3>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input disabled={locked} className={inputClass} type="number" min="0" dir="ltr" placeholder={L.mileage} aria-label={L.mileage} value={details.mileage} onChange={(e) => setDetails({ ...details, mileage: e.target.value })} />
                  <select disabled={locked} className={inputClass} aria-label={L.fuel} value={details.fuel_level} onChange={(e) => setDetails({ ...details, fuel_level: e.target.value })}>
                    {Object.entries(L.fuels).map(([k, v]) => <option key={k} value={k}>{k ? `${L.fuel}: ${v}` : L.fuel}</option>)}
                  </select>
                  <input disabled={locked} className={inputClass} placeholder={L.inspector} aria-label={L.inspector} value={details.inspector} onChange={(e) => setDetails({ ...details, inspector: e.target.value })} />
                  <input disabled={locked} className={`${inputClass} sm:col-span-3`} placeholder={L.warning} aria-label={L.warning} value={details.warning_lights} onChange={(e) => setDetails({ ...details, warning_lights: e.target.value })} />
                  <textarea disabled={locked} rows={2} className={`${inputClass} sm:col-span-3`} placeholder={L.exterior} aria-label={L.exterior} value={details.exterior_notes} onChange={(e) => setDetails({ ...details, exterior_notes: e.target.value })} />
                  <input disabled={locked} className={`${inputClass} sm:col-span-3`} placeholder={L.belongings} aria-label={L.belongings} value={details.belongings} onChange={(e) => setDetails({ ...details, belongings: e.target.value })} />
                  <textarea disabled={locked} rows={2} className={`${inputClass} sm:col-span-3`} placeholder={L.summary} aria-label={L.summary} value={details.summary} onChange={(e) => setDetails({ ...details, summary: e.target.value })} />
                </div>
                {!locked && (
                  <FormActions className="mt-2">
                    <button className={btnDark} onClick={saveDetails}>{L.save}</button>
                    <button className={btn} onClick={() => pickPhoto(null)}>+ {L.generalPhotos}</button>
                  </FormActions>
                )}
                <Photos photos={selected.photos} onRemove={delPhoto} locked={locked} L={L} />

                {groups.length === 0 && (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200">{L.noItems}</p>
                )}
                {groups.map(([sys, items]) => (
                  <div key={sys} className="mt-4">
                    <h4 className="text-sm font-extrabold">{sysName(sys)}</h4>
                    <div className="mt-1 grid gap-2">
                      {items.map((it) => (
                        <div key={it.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="min-w-40 flex-1 text-sm font-semibold">{it.name}</span>
                            {locked ? (
                              <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${badgeStyle[it.condition]}`}>{L.cond[it.condition]}{it.severity ? ` · ${L.sev[it.severity]}` : ''}</span>
                            ) : (
                              <>
                                {CONDITIONS.map((c) => (
                                  <button key={c} onClick={() => setItem(it, (c === 'follow_up' || c === 'repair') && !it.severity ? { condition: c, severity: 'medium' } : { condition: c })} className={`min-h-9 rounded-lg px-3 text-xs font-bold ${it.condition === c ? condStyle[c] : 'border border-slate-300 dark:border-slate-700'}`}>{L.cond[c]}</button>
                                ))}
                                {(it.condition === 'follow_up' || it.condition === 'repair') && (
                                  <select aria-label={L.sev['']} className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs dark:border-slate-700 dark:bg-slate-900" value={it.severity} onChange={(e) => setItem(it, { severity: e.target.value })}>
                                    {Object.entries(L.sev).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                  </select>
                                )}
                              </>
                            )}
                          </div>
                          {!locked && (
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              <input className={`${inputClass} flex-1`} placeholder={L.notes} aria-label={`${L.notes} ${it.name}`} defaultValue={it.notes} onBlur={(e) => e.target.value !== it.notes && setItem(it, { notes: e.target.value })} />
                              <button className={btn} onClick={() => pickPhoto(it)}>+ {L.addPhoto}</button>
                              <button className="text-xs text-red-600 underline" onClick={() => delItem(it)}>{L.deleteItem}</button>
                            </div>
                          )}
                          {locked && it.notes && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{it.notes}</p>}
                          <Photos photos={it.photos} onRemove={delPhoto} locked={locked} L={L} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {!locked && (
                  <form onSubmit={addItem} className="mt-4 flex flex-wrap gap-2">
                    <select className={`${inputClass} sm:w-40`} aria-label={L.addItem} value={newItem.system} onChange={(e) => setNewItem({ ...newItem, system: e.target.value })}>
                      {Object.keys(SYSTEMS).map((k) => <option key={k} value={k}>{sysName(k)}</option>)}
                    </select>
                    <input className={`${inputClass} sm:w-64`} placeholder={L.itemName} value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
                    <FormActions className="w-full"><button type="submit" className={btn}>{L.addItem}</button></FormActions>
                  </form>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 dark:bg-slate-900">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{L.counts(selected.counts)}</span>
                  <span className="ms-auto" />
                  {!locked && <button className="min-h-10 rounded-lg bg-signal-500 px-4 text-xs font-bold text-white" onClick={complete}>{L.complete}</button>}
                  {locked && (
                    <>
                      <button className="min-h-10 rounded-xl bg-emerald-700 px-4 text-xs font-bold text-white" onClick={whatsapp}>{L.whatsapp}</button>
                      <button className={btn} onClick={copy}>{L.copyLink}</button>
                      {selected.shared_at && <a className={`${btn} inline-flex items-center`} href={link(selected)} target="_blank" rel="noreferrer">{L.openReport}</a>}
                      <button className={btn} onClick={reopen}>{L.reopen}</button>
                    </>
                  )}
                  {!locked && <button className="min-h-10 rounded-xl border border-red-300 px-3 text-xs font-bold text-red-700" onClick={remove}>{L.delete}</button>}
                </div>
                {!locked && <p className="mt-1 text-xs text-slate-500">{L.completeHelp}</p>}
                {selected.shared_at && <p className="mt-1 text-xs text-slate-500">{L.sharedOn}: {formatDate(selected.shared_at, isAr)}</p>}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}
