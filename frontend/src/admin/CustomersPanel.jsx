import { Fragment, useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faStar } from '@fortawesome/free-solid-svg-icons'
import { apiErrorMessage } from '../utils/apiErrors'
import { invoiceStatusText, workOrderStatusText } from '../utils/statusLabels'
import api from '../api/client'
import IntervalFields, { DEFAULT_INTERVAL, parseInterval } from './IntervalFields'
import { isMobilePhone, normalizePhone, phoneKind, waLink } from '../utils/whatsapp'
import { showToast } from '../components/Toast'
import FormActions from '../components/FormActions'
import { askConfirm } from '../components/ActionSheet'
import DateSelect from '../components/DateSelect'
import { formatDate, dateSelectLabels } from '../utils/dates'
import { Num } from '../utils/bidi'
import { fmtMoney } from '../utils/money'
import Plate from '../components/Plate'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-white'

const labelClass = 'text-xs font-semibold text-slate-500 dark:text-slate-400'

const emptyForm = { name: '', phone: '', notes: '' }
const emptyCar = { make: '', model: '', year: '', plate_number: '', mileage: '', next_maintenance_date: '', ...DEFAULT_INTERVAL }

const T = {
  ar: {
    cars: 'عربيات العميل',
    noCars: 'مفيش عربية مسجلة للعميل ده',
    addCar: 'إضافة عربية',
    openCard: 'العربيات والسجل',
    closeCard: 'إغلاق',
    totalSpent: 'إجمالي المصروف',
    openOrders: 'أوامر شغل مفتوحة',
    workOrders: 'أوامر الشغل',
    invoices: 'الفواتير',
    noHistory: 'مفيش سجل للعربية دي لسه',
    noOrders: 'مفيش أوامر شغل',
    noInvoices: 'مفيش فواتير',
    carHistory: 'سجل الصيانة',
    carMake: 'الماركة',
    carModel: 'الموديل',
    carYear: 'سنة الصنع',
    carPlate: 'رقم اللوحة',
    nextService: 'موعد الصيانة القادمة',
    addCarTitle: 'عربية جديدة للعميل',
    editCarTitle: 'تعديل بيانات العربية',
    carMileage: 'العداد (كم)',
    editCar: 'تعديل',
    carMileageError: 'العداد لازم يكون رقم صحيح',
    carRequired: 'الماركة والموديل مطلوبين',
    savingCar: 'جاري الحفظ...',
    carsCount: 'عدد العربيات',
    unpaid: 'مستحق',
    directSales: 'مشتريات من غير أمر شغل',
  },
  en: {
    cars: 'Customer cars',
    noCars: 'No cars for this customer yet',
    addCar: 'Add car',
    openCard: 'Cars & history',
    closeCard: 'Close',
    totalSpent: 'Total spent',
    openOrders: 'Open work orders',
    workOrders: 'Work orders',
    invoices: 'Invoices',
    noHistory: 'No service history for this car yet',
    noOrders: 'No work orders',
    noInvoices: 'No invoices',
    carHistory: 'Service history',
    carMake: 'Make',
    carModel: 'Model',
    carYear: 'Year',
    carPlate: 'Plate',
    nextService: 'Next service',
    addCarTitle: 'New car for this customer',
    editCarTitle: 'Edit this car',
    carMileage: 'Odometer (km)',
    editCar: 'Edit',
    carMileageError: 'Odometer must be a whole number',
    carRequired: 'Make and model are required',
    savingCar: 'Saving...',
    carsCount: 'Cars',
    unpaid: 'Unpaid',
    directSales: 'Bought without a work order',
  },
}

export default function CustomersPanel() {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const L = T[isAr ? 'ar' : 'en']

  const [customers, setCustomers] = useState([])
  const [listState, setListState] = useState('loading')
  const [search, setSearch] = useState('')
  const [onlyFavorites, setOnlyFavorites] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [firstCar, setFirstCar] = useState(emptyCar)
  const [formError, setFormError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [saving, setSaving] = useState(false)
  const [listError, setListError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [openId, setOpenId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [detailFor, setDetailFor] = useState(null)
  const [openCarId, setOpenCarId] = useState(null)
  const [carForm, setCarForm] = useState(null)
  const [carSaving, setCarSaving] = useState(false)
  const [carError, setCarError] = useState('')

  const load = useCallback(() => {
    let cancelled = false
    const run = (attempt) => {
      setListState('loading')
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (onlyFavorites) params.set('favorite', '1')
      const qs = params.toString()
      const query = qs ? `?${qs}` : ''
      api
        .get(`/admin/customers/${query}`)
        .then((res) => {
          if (cancelled) return
          if (!Array.isArray(res.data)) {
            setListError(isAr ? 'رد غير متوقع من السيرفر' : 'Unexpected response from the server')
            setListState('error')
            return
          }
          setCustomers(res.data)
          setListError('')
          setListState('ready')
        })
        .catch((err) => {
          if (cancelled) return
          if (attempt < 1) {
            setTimeout(() => !cancelled && run(attempt + 1), 1500)
            return
          }
          const status = err?.response?.status
          setListError(status ? `${isAr ? 'خطأ' : 'Error'} ${status}` : (isAr ? 'مش قادرين نوصل للسيرفر' : 'Could not reach the server'))
          setListState('error')
        })
    }
    run(0)
    return () => { cancelled = true }
  }, [search, onlyFavorites, reloadKey, isAr])

  useEffect(() => {
    const cleanup = load()
    return typeof cleanup === 'function' ? cleanup : undefined
  }, [load])

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  const openAdd = () => {
    setForm(emptyForm)
    setFirstCar(emptyCar)
    setEditingId(null)
    setFormError('')
    setPhoneError('')
    setShowForm(true)
  }

  const openEdit = (c) => {
    setForm({ name: c.name, phone: c.phone, notes: c.notes || '' })
    setEditingId(c.id)
    setFormError('')
    setPhoneError('')
    setShowForm(true)
  }

  const submit = async (e, confirmDuplicate = false) => {
    if (e && e.preventDefault) e.preventDefault()
    if (!form.name.trim() || !form.phone.trim()) {
      setFormError(t('customers.required'))
      return
    }
    const phone = normalizePhone(form.phone)
    if (!phoneKind(phone)) {
      setPhoneError(t('customers.invalidPhone'))
      setFormError('')
      return
    }
    // العربية بتتراجع قبل الحفظ، عشان العميل ميتسجلش لوحده وبعدين نقول فشل
    const make = firstCar.make.trim()
    const model = firstCar.model.trim()
    const interval = parseInterval(firstCar, isAr)
    if (!editingId) {
      const carTyped = make || model || firstCar.plate_number.trim() || firstCar.year || firstCar.mileage
      if (carTyped && !(make && model)) {
        setFormError(isAr ? 'اكتب ماركة العربية وموديلها، أو سيب بيانات العربية كلها فاضية.' : 'Enter the car make and model, or leave all car details empty.')
        return
      }
      if (make && interval.error) {
        setFormError(interval.error)
        return
      }
    }
    setPhoneError('')
    setSaving(true)
    setFormError('')
    const payload = { ...form, phone }
    if (confirmDuplicate) payload.confirm_duplicate = true
    try {
      if (editingId) {
        await api.patch(`/admin/customers/${editingId}/`, payload)
      } else {
        const res = await api.post('/admin/customers/', payload)
        const newId = res.data?.id
        const hasCar = make && model
        if (newId && hasCar) {
          const carPayload = {
            customer: newId,
            make,
            model,
            year: firstCar.year || null,
            plate_number: firstCar.plate_number.trim(),
            mileage: firstCar.mileage === '' ? null : Number(firstCar.mileage),
            next_maintenance_date: firstCar.next_maintenance_date || null,
            service_interval_months: interval.months,
            service_interval_km: interval.km,
            vehicle_type: firstCar.vehicle_type || '',
          }
          try {
            await api.post('/admin/vehicles/', carPayload)
          } catch (carErr) {
            const dupCar = carErr?.response?.data?.duplicate_vehicle
            if (dupCar && await askConfirm(`${carErr.response.data.plate_number?.[0] || ''}\n${isAr ? 'تسجّلها برضه؟' : 'Save it anyway?'}`)) {
              await api.post('/admin/vehicles/', { ...carPayload, confirm_duplicate: true })
            } else {
              // العميل اتسجل خلاص: بنقفل الفورم عشان محدش يحفظه مرتين
              setShowForm(false); setForm(emptyForm); setFirstCar(emptyCar); load()
              showToast(dupCar
                ? (isAr ? 'العميل اتسجّل من غير العربية، لأن اللوحة متسجلة قبل كده.' : 'The customer was saved without the car because the plate already exists.')
                : (isAr ? 'العميل اتسجّل، بس العربية لأ. ضيفها من صفحة العميل.' : 'The customer was saved, but the car was not. Add it from the customer page.'), 'error')
              return
            }
          }
        }
      }
      setShowForm(false)
      setForm(emptyForm)
      setFirstCar(emptyCar)
      setPhoneError('')
      showToast(editingId ? (isAr ? 'تم حفظ بيانات العميل' : 'Customer updated') : (isAr ? 'تمت إضافة العميل' : 'Customer added'))
      load()
    } catch (err) {
      const data = err?.response?.data
      const duplicate = data?.duplicate_customer
      if (duplicate && !confirmDuplicate) {
        setSaving(false)
        if (await askConfirm(t('customers.duplicateConfirm', { name: duplicate.name }))) {
          await submit(null, true)
        } else {
          setFormError(t('customers.duplicateCancelled', { name: duplicate.name }))
        }
        return
      }
      const serverPhoneError = data?.phone
      if (serverPhoneError) {
        setPhoneError(Array.isArray(serverPhoneError) ? serverPhoneError[0] : String(serverPhoneError))
      } else {
        setFormError(apiErrorMessage(err, t('customers.saveError')))
      }
    } finally {
      setSaving(false)
    }
  }

  const remove = async (c) => {
    if (!await askConfirm(t('customers.confirmDelete', { name: c.name }))) return
    const snapshot = customers
    // الكارت بيختفي على طول، ولو السيرفر رفض بنرجّعه
    setCustomers((list) => list.filter((item) => item.id !== c.id))
    if (openId === c.id) {
      setOpenId(null)
      setDetail(null)
      setDetailFor(null)
    }
    try {
      await api.delete(`/admin/customers/${c.id}/`)
      showToast(isAr ? 'تم حذف العميل' : 'Customer deleted')
    } catch (err) {
      setCustomers(snapshot)
      const detail = err?.response?.data?.detail
      showToast(detail || (isAr ? 'مش قادرين نحذف العميل' : 'Could not delete the customer'), 'error')
    }
  }

  const firstCarLabel = (c) => (c.vehicles && c.vehicles.length ? c.vehicles[0].label : '')

  const welcomeMsg = (c) =>
    t('customers.welcomeMsg', { name: c.name, car: firstCarLabel(c) || '—' })

  const toggleCard = (c) => {
    if (openId === c.id) {
      setOpenId(null)
      setDetail(null)
      setDetailFor(null)
      setCarForm(null)
      return
    }
    setOpenId(c.id)
    setCarForm(null)
    setOpenCarId(null)
    setDetail(null)
    setDetailFor(c.id)
    api
      .get(`/admin/customers/${c.id}/history/`)
      .then((r) => setDetail(r.data))
      .catch(() => setDetail(null))
  }

  const startAddCar = () => {
    setCarError('')
    setCarForm({ ...emptyCar })
  }

  const saveCar = async (customerId) => {
    if (!carForm.make.trim() || !carForm.model.trim()) {
      setCarError(L.carRequired)
      return
    }
    const rawMileage = carForm.mileage === '' || carForm.mileage === null ? null : Number(carForm.mileage)
    if (rawMileage !== null && (!Number.isInteger(rawMileage) || rawMileage < 0)) {
      setCarError(L.carMileageError)
      return
    }
    const interval = parseInterval(carForm, isAr)
    if (interval.error) {
      setCarError(interval.error)
      return
    }
    setCarSaving(true)
    setCarError('')
    try {
      const payload = {
        service_interval_months: interval.months,
        service_interval_km: interval.km,
        make: carForm.make.trim(),
        model: carForm.model.trim(),
        year: carForm.year || null,
        plate_number: carForm.plate_number.trim(),
        mileage: rawMileage,
        next_maintenance_date: carForm.next_maintenance_date || null,
        vehicle_type: carForm.vehicle_type || '',
      }
      const saveCarReq = (extra = {}) => (carForm.id
        ? api.patch(`/admin/vehicles/${carForm.id}/`, { ...payload, ...extra })
        : api.post('/admin/vehicles/', { customer: customerId, ...payload, ...extra }))
      try {
        await saveCarReq()
      } catch (firstErr) {
        const d = firstErr?.response?.data
        if (!d?.duplicate_vehicle) throw firstErr
        if (!await askConfirm(`${d.plate_number?.[0] || ''}\n${isAr ? 'تسجّلها برضه؟' : 'Save it anyway?'}`)) {
          setCarError(d.plate_number?.[0] || '')
          return
        }
        await saveCarReq({ confirm_duplicate: true })
      }
      setCarForm(null)
      load()
      api.get(`/admin/customers/${customerId}/history/`).then((r) => setDetail(r.data)).catch(() => {})
    } catch (err) {
      const data = err?.response?.data
      const apiMsg = data && (data.service_interval_months?.[0] || data.service_interval_km?.[0])
      setCarError(apiMsg || apiErrorMessage(err, t('customers.saveError')))
    } finally {
      setCarSaving(false)
    }
  }

  const toggleFavorite = async (customer) => {
    const next = !customer.is_favorite
    // النجمة بتتقلب على طول، والطلب بيمشي في الخلفية
    setCustomers((list) => {
      if (onlyFavorites && !next) return list.filter((c) => c.id !== customer.id)
      return list.map((c) => (c.id === customer.id ? { ...c, is_favorite: next } : c))
    })
    showToast(
      next
        ? (isAr ? 'تمت الإضافة إلى المفضلة' : 'Added to favorites')
        : (isAr ? 'تمت الإزالة من المفضلة' : 'Removed from favorites')
    )
    try {
      await api.patch(`/admin/customers/${customer.id}/`, { is_favorite: next })
    } catch {
      setCustomers((list) => list.map((c) => (c.id === customer.id ? { ...c, is_favorite: !next } : c)))
      showToast(isAr ? 'مش قادرين نحفظ النجمة' : 'Could not save the star', 'error')
    }
  }

  const carBlocks = detail?.vehicles || []

  // أقرب صيانة جاية للعميل (أقدم تاريخ في عربياته)
  const nextService = (c) => {
    const d = (c.vehicles || []).map((v) => v.next_maintenance_date).filter(Boolean).sort()[0]
    return d ? formatDate(d, isAr) : '—'
  }

  const renderOpen = (c) => openId !== c.id ? null : (
                  <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                    {detailFor === c.id && !detail && <p className="text-sm text-slate-500 dark:text-slate-400">...</p>}
                    {detailFor === c.id && detail && (
                      <>
                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
                          <span>
                            <span className="text-slate-500 dark:text-slate-400">{L.totalSpent}: </span>
                            <b><Num>{fmtMoney(detail.totals.total_spent)} EGP</Num></b>
                          </span>
                          <span>
                            <span className="text-slate-500 dark:text-slate-400">{L.openOrders}: </span>
                            <b>{detail.totals.open_work_orders}</b>
                          </span>
                          {Number(detail.totals.unpaid) > 0 && (
                            <span>
                              <span className="text-slate-500 dark:text-slate-400">{L.unpaid}: </span>
                              <b><Num>{fmtMoney(detail.totals.unpaid)} EGP</Num></b>
                            </span>
                          )}
                        </div>

                        {carBlocks.length === 0 && <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">{L.noCars}</p>}

                        {carBlocks.map((block) => {
                          const v = block.vehicle
                          const carOpen = openCarId === v.id
                          return (
                            <div key={v.id} className="mt-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 bg-white dark:bg-slate-900">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="font-bold">{v.make} {v.model}</span>
                                  {v.year && <span className="ms-1 text-sm text-slate-500 dark:text-slate-400">({v.year})</span>}
                                  <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                                  <Plate value={v.plate_number} size="sm" />
                                  {v.mileage != null && (
                                    <>
                                      <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                                      <Num className="text-xs text-slate-500 dark:text-slate-400">{Number(v.mileage).toLocaleString()} كم</Num>
                                    </>
                                  )}
                                  {v.next_maintenance_date && (
                                    <>
                                      <span className="mx-2 text-slate-500 dark:text-slate-400">|</span>
                                      <span className="text-xs text-slate-500 dark:text-slate-400">{L.nextService}: </span>
                                      <span className="text-xs font-semibold">{formatDate(v.next_maintenance_date, isAr)}</span>
                                    </>
                                  )}
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    onClick={() => {
                                      setCarError('')
                                      setCarForm({
                                        id: v.id,
                                        make: v.make || '',
                                        model: v.model || '',
                                        year: v.year || '',
                                        plate_number: v.plate_number || '',
                                        mileage: v.mileage ?? '',
                                        vehicle_type: v.vehicle_type || '',
                                        next_maintenance_date: v.next_maintenance_date || '',
                                        service_interval_months: v.service_interval_months ?? DEFAULT_INTERVAL.service_interval_months,
                                        service_interval_km: v.service_interval_km ?? DEFAULT_INTERVAL.service_interval_km,
                                      })
                                    }}
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                                  >
                                    {L.editCar}
                                  </button>
                                  <button
                                    onClick={() => setOpenCarId(carOpen ? null : v.id)}
                                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold dark:border-slate-700"
                                  >
                                    {carOpen ? L.closeCard : L.carHistory}
                                  </button>
                                </div>
                              </div>

                              {carOpen && (
                                <div className="mt-3 border-t border-slate-100 pt-2 dark:border-slate-800">
                                  <p className="text-sm font-bold">
                                    {L.totalSpent}: <Num>{fmtMoney(block.total_spent)} EGP</Num>
                                  </p>
                                  <h5 className="mt-3 text-xs font-extrabold text-slate-500 dark:text-slate-400">{L.workOrders}</h5>
                                  {block.work_orders.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noOrders}</p>}
                                  {block.work_orders.map((o) => (
                                    <div key={o.id} className="mt-1 flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5 text-sm dark:border-slate-800">
                                      <span><b>{o.number}</b> — {o.complaint || '—'}</span>
                                      <span className="text-xs text-slate-500 dark:text-slate-400">{workOrderStatusText(o, i18n.language)} · <Num>{fmtMoney(o.total)} EGP</Num> · {formatDate(o.opened_at, isAr)}</span>
                                    </div>
                                  ))}
                                  <h5 className="mt-3 text-xs font-extrabold text-slate-500 dark:text-slate-400">{L.invoices}</h5>
                                  {block.invoices.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{L.noInvoices}</p>}
                                  {block.invoices.map((i) => (
                                    <div key={i.id} className="mt-1 flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5 text-sm dark:border-slate-800">
                                      <span><b>{i.number}</b> — {formatDate(i.issued_at, isAr)}</span>
                                      <span className="text-xs text-slate-500 dark:text-slate-400">{invoiceStatusText(i, i18n.language)} · {fmtMoney(i.total)} EGP</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )
                        })}
                        {detail.sales?.length > 0 && (
                          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
                            <h5 className="text-sm font-bold">{L.directSales}</h5>
                            {detail.sales.map((i) => (
                              <div key={i.id} className="mt-1 flex flex-wrap justify-between gap-2 border-b border-slate-100 py-1.5 text-sm last:border-0 dark:border-slate-800">
                                <span><b>{i.number}</b> — {i.lines.map((l) => l.description).join('، ')}</span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">{invoiceStatusText(i, i18n.language)} · <Num>{fmtMoney(i.total)} EGP</Num> · {formatDate(i.issued_at, isAr)}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {carForm ? (
                      <div className="mt-4 grid gap-2 rounded-xl border border-signal-200 bg-signal-50 p-3 sm:grid-cols-2 dark:border-signal-900 dark:bg-slate-900">
                        <h5 className="text-sm font-bold sm:col-span-2">{carForm.id ? L.editCarTitle : L.addCarTitle}</h5>
                        <input className={inputClass} placeholder={L.carMake} value={carForm.make} onChange={(e) => setCarForm({ ...carForm, make: e.target.value })} />
                        <input className={inputClass} placeholder={L.carModel} value={carForm.model} onChange={(e) => setCarForm({ ...carForm, model: e.target.value })} />
                        <input className={inputClass} placeholder={L.carPlate} value={carForm.plate_number} onChange={(e) => setCarForm({ ...carForm, plate_number: e.target.value })} />
                        <input className={inputClass} type="number" placeholder={L.carYear} value={carForm.year} onChange={(e) => setCarForm({ ...carForm, year: e.target.value })} />
                        <input className={inputClass} type="number" min="0" placeholder={L.carMileage} value={carForm.mileage} onChange={(e) => setCarForm({ ...carForm, mileage: e.target.value })} />
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-300">{L.nextService}</label>
                          <DateSelect
                            value={carForm.next_maintenance_date}
                            onChange={(v) => setCarForm({ ...carForm, next_maintenance_date: v })}
                            isAr={isAr}
                            labels={dateSelectLabels(isAr)}
                            minYear={new Date().getFullYear() - 1}
                            maxYear={new Date().getFullYear() + 5}
                          />
                        </div>
                        <IntervalFields form={carForm} setForm={setCarForm} isAr={isAr} />
                        {carError && <p className="text-sm text-red-700 dark:text-red-400 sm:col-span-2">{carError}</p>}
                        <FormActions className="sm:col-span-2">
                          <button
                            onClick={() => saveCar(c.id)}
                            disabled={carSaving}
                            className="rounded-lg bg-signal-500 px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
                          >
                            {carSaving ? L.savingCar : t('customers.save')}
                          </button>
                          <button
                            onClick={() => setCarForm(null)}
                            className="rounded-lg border border-slate-300 px-5 py-2 text-sm font-semibold dark:border-slate-700"
                          >
                            {t('customers.cancel')}
                          </button>
                        </FormActions>
                      </div>
                    ) : (
                      <button
                        onClick={startAddCar}
                        className="mt-4 rounded-xl border border-signal-400 px-4 py-2 text-sm font-bold text-signal-700 dark:border-signal-700 dark:text-signal-400"
                      >
                        + {L.addCar}
                      </button>
                    )}
                  </div>
  )

  return (
    <div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <input
          className={`${inputClass} max-w-xs`}
          placeholder={t('customers.search')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <button
          onClick={() => setOnlyFavorites((v) => !v)}
          className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold transition ${
            onlyFavorites
              ? 'border-signal-500 bg-plate-700 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:border-signal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
          }`}
        >
          <FontAwesomeIcon icon={faStar} />
          {isAr ? 'المفضلين' : 'Favorites'}
        </button>
        <button
          onClick={openAdd}
          className="rounded-lg bg-signal-500 px-5 py-2 text-sm font-bold text-white hover:bg-signal-600"
        >
          {t('customers.add')}
        </button>
      </div>

      <Drawer
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editingId ? t('customers.editTitle') : t('customers.addTitle')}
        onSubmit={submit}
        footer={
          <>
            <button type="submit" disabled={saving} className={drawerBtn.primary}>
              {saving ? t('customers.saving') : t('customers.save')}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className={drawerBtn.secondary}>
              {t('customers.cancel')}
            </button>
          </>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('customers.name')} required>
            <input className={fieldClass} autoComplete="off" value={form.name} onChange={set('name')} />
          </Field>
          <label className="grid content-start gap-1.5">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {t('customers.phone')}<span aria-hidden="true" className="ms-0.5 text-red-600 dark:text-red-400">*</span>
            </span>
            <input
              className={`${fieldClass} ${phoneError ? 'border-red-500 dark:border-red-500' : ''}`}
              dir="ltr"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              aria-invalid={phoneError ? true : undefined}
              value={form.phone}
              onChange={(e) => { setForm({ ...form, phone: e.target.value }); setPhoneError('') }}
            />
            {phoneError
              ? <span className="text-xs font-semibold text-red-700 dark:text-red-400">{phoneError}</span>
              : <span className="text-xs text-slate-500 dark:text-slate-400">{t('customers.phoneHint')}</span>}
          </label>
          <Field label={t('customers.notes')} className="sm:col-span-2">
            <textarea className={fieldClass} rows={2} value={form.notes} onChange={set('notes')} />
          </Field>

          {!editingId && (
            <fieldset className="grid gap-4 border-t border-slate-200 pt-5 sm:col-span-2 sm:grid-cols-2 dark:border-slate-800">
              <legend className="sr-only">{L.addCarTitle}</legend>
              <h3 aria-hidden="true" className="font-display text-base font-bold sm:col-span-2">{L.addCarTitle}</h3>
              <Field label={L.carMake}>
                <input className={fieldClass} value={firstCar.make} onChange={(e) => setFirstCar({ ...firstCar, make: e.target.value })} />
              </Field>
              <Field label={L.carModel}>
                <input className={fieldClass} value={firstCar.model} onChange={(e) => setFirstCar({ ...firstCar, model: e.target.value })} />
              </Field>
              <Field label={L.carPlate} hint={isAr ? 'مثال: ق ل م 4827' : 'e.g. ABC 1234'}>
                <input className={fieldClass} value={firstCar.plate_number} onChange={(e) => setFirstCar({ ...firstCar, plate_number: e.target.value })} />
                {firstCar.plate_number.trim() && <Plate value={firstCar.plate_number} size="sm" className="mt-1 justify-self-start" />}
              </Field>
              <Field label={L.carYear}>
                <input className={fieldClass} type="number" inputMode="numeric" value={firstCar.year} onChange={(e) => setFirstCar({ ...firstCar, year: e.target.value })} />
              </Field>
              <Field label={L.carMileage} hint={isAr ? 'العداد بالكيلومتر' : 'Odometer in km'}>
                <input className={fieldClass} type="number" min="0" inputMode="numeric" value={firstCar.mileage} onChange={(e) => setFirstCar({ ...firstCar, mileage: e.target.value })} />
              </Field>
              <div className="grid content-start gap-1.5 sm:col-span-2">
                <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{L.nextService}</span>
                <DateSelect
                  value={firstCar.next_maintenance_date}
                  onChange={(v) => setFirstCar({ ...firstCar, next_maintenance_date: v })}
                  isAr={isAr}
                  labels={dateSelectLabels(isAr)}
                  minYear={new Date().getFullYear() - 1}
                  maxYear={new Date().getFullYear() + 5}
                />
              </div>
              <IntervalFields form={firstCar} setForm={setFirstCar} isAr={isAr} />
            </fieldset>
          )}
        </div>
        {formError && <p role="alert" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-400">{formError}</p>}
      </Drawer>

      {listState === 'loading' && <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>}
      {listState === 'error' && (
        <div className="mt-8">
          <p className="text-red-700 dark:text-red-400">{t('admin.error')}{listError ? ` — ${listError}` : ''}</p>
          <button
            onClick={() => setReloadKey((k) => k + 1)}
            className="mt-3 rounded-lg border border-slate-300 px-5 py-2 text-sm font-bold dark:border-slate-700"
          >
            {t('admin.retry')}
          </button>
        </div>
      )}
      {listState === 'ready' && customers.length === 0 && (
        <p className="mt-8 text-slate-500 dark:text-slate-400">{t('customers.empty')}</p>
      )}

      {listState === 'ready' && customers.length > 0 && (
        <>
        <div className="mt-6 hidden overflow-hidden rounded-xl border border-slate-200 lg:block dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs font-bold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2.5 text-start">{isAr ? 'العميل' : 'Customer'}</th>
                <th className="px-3 py-2.5 text-start">{isAr ? 'العربيات' : 'Cars'}</th>
                <th className="px-3 py-2.5 text-start">{L.nextService}</th>
                <th className="px-3 py-2.5 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const isOpen = openId === c.id
                return (
                  <Fragment key={c.id}>
                    <tr className="border-t border-slate-100 align-middle dark:border-slate-800">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleFavorite(c)}
                            aria-label={isAr ? 'تمييز العميل كمفضل' : 'Mark customer as favorite'}
                            aria-pressed={!!c.is_favorite}
                            className={`shrink-0 rounded-full p-2 transition ${c.is_favorite ? 'text-signal-500 hover:bg-signal-50 dark:hover:bg-slate-800' : 'text-slate-300 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'}`}
                          >
                            <FontAwesomeIcon icon={faStar} />
                          </button>
                          <div>
                            <div className="font-extrabold">{c.name}</div>
                            <div dir="ltr" className="whitespace-nowrap text-start font-mono text-xs text-slate-500 dark:text-slate-400">{c.phone}</div>
                            {c.phone_needs_review && <p className="text-xs font-semibold text-plate-700 dark:text-signal-400">{t('customers.phoneNeedsReview')}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                        {(c.vehicles || []).length === 0 ? '—' : (c.vehicles || []).map((v) => (
                          <div key={v.id} className="flex flex-wrap items-center gap-x-2">
                            <span>{v.make} {v.model}</span>
                            <Plate value={v.plate_number} size="xs" />
                          </div>
                        ))}
                      </td>
                      <td className="px-3 py-3">
                        <span className="whitespace-nowrap">{nextService(c)}</span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-nowrap items-center justify-end gap-1.5">
                          <button onClick={() => toggleCard(c)} className="min-h-9 whitespace-nowrap rounded-lg bg-plate-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-plate-800 dark:bg-band dark:text-slate-950">
                            {isOpen ? L.closeCard : L.openCard}
                          </button>
                          {isMobilePhone(c.phone) ? (
                            <a href={waLink(c.phone, welcomeMsg(c))} target="_blank" rel="noreferrer" className="min-h-9 whitespace-nowrap rounded-lg bg-emerald-700 px-3 py-2 text-center text-xs font-bold text-white hover:bg-emerald-800">
                              {t('customers.whatsapp')}
                            </a>
                          ) : (
                            <span className="whitespace-nowrap rounded-lg border border-dashed border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                              {!c.phone ? (isAr ? 'من غير رقم' : 'No phone number') : c.phone_needs_review ? t('customers.noWhatsappReview') : t('customers.noWhatsapp')}
                            </span>
                          )}
                          <button onClick={() => openEdit(c)} className="min-h-9 whitespace-nowrap rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold dark:border-slate-700">{t('customers.edit')}</button>
                          <button onClick={() => remove(c)} className="min-h-9 whitespace-nowrap rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 dark:border-red-900 dark:text-red-400">{t('customers.delete')}</button>
                        </div>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="border-t border-slate-100 dark:border-slate-800">
                        <td colSpan={4} className="bg-slate-50/60 px-4 pb-4 dark:bg-slate-900/40">{renderOpen(c)}</td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-6 grid gap-3 lg:hidden">
          {customers.map((c) => {
            const isOpen = openId === c.id
            return (
              <div
                key={c.id}
                className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-base font-extrabold leading-tight">{c.name}</div>
                    <div dir="ltr" className="mt-1 whitespace-nowrap font-mono text-sm text-slate-500 dark:text-slate-400">
                      {c.phone}
                    </div>
                    {c.phone_needs_review && (
                      <p className="mt-1 text-xs font-semibold text-plate-700 dark:text-signal-400">
                        {t('customers.phoneNeedsReview')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(c)}
                    aria-label={isAr ? 'تمييز العميل كمفضل' : 'Mark customer as favorite'}
                    aria-pressed={!!c.is_favorite}
                    className={`shrink-0 rounded-full p-2 transition ${
                      c.is_favorite
                        ? 'text-signal-500 hover:bg-signal-50 dark:hover:bg-slate-800'
                        : 'text-slate-300 hover:bg-slate-100 dark:text-slate-600 dark:hover:bg-slate-800'
                    }`}
                  >
                    <FontAwesomeIcon icon={faStar} />
                  </button>
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                  <div>
                    <dt className={labelClass}>{L.carsCount}</dt>
                    <dd className="mt-0.5">{c.vehicle_count ?? (c.vehicles?.length || 0)}</dd>
                  </div>
                  <div>
                    <dt className={labelClass}>{L.nextService}</dt>
                    <dd className="mt-0.5 whitespace-nowrap">{nextService(c)}</dd>
                  </div>
                </dl>

                {(c.vehicles || []).length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-slate-600 dark:text-slate-300">
                    {(c.vehicles || []).map((v) => (
                      <li key={v.id} className="flex flex-wrap items-center gap-x-2">
                        <span>{v.make} {v.model}</span>
                        <Plate value={v.plate_number} size="xs" />
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                  <button
                    onClick={() => toggleCard(c)}
                    className="rounded-lg bg-plate-700 px-3 py-2 text-sm font-bold text-white hover:bg-plate-800 dark:bg-band dark:text-slate-950"
                  >
                    {isOpen ? L.closeCard : L.openCard}
                  </button>
                  {isMobilePhone(c.phone) ? (
                    <a
                      href={waLink(c.phone, welcomeMsg(c))}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-emerald-700 px-3 py-2 text-center text-sm font-bold text-white hover:bg-emerald-800"
                    >
                      {t('customers.whatsapp')}
                    </a>
                  ) : (
                    <span className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-center text-xs font-semibold text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      {!c.phone ? (isAr ? 'من غير رقم' : 'No phone number') : c.phone_needs_review ? t('customers.noWhatsappReview') : t('customers.noWhatsapp')}
                    </span>
                  )}
                  <button
                    onClick={() => openEdit(c)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold dark:border-slate-700"
                  >
                    {t('customers.edit')}
                  </button>
                  <button
                    onClick={() => remove(c)}
                    className="rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-600 dark:border-red-900"
                  >
                    {t('customers.delete')}
                  </button>
                </div>

                {renderOpen(c)}
              </div>
            )
          })}
        </div>
        </>
      )}
    </div>
  )
}
