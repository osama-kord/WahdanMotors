import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../api/client'
import { errorText } from '../utils/passwordErrors'
import { showToast } from '../components/Toast'
import { askConfirm } from '../components/ActionSheet'
import Drawer, { Field } from '../components/Drawer'
import { drawerBtn, fieldClass } from '../components/drawerStyles'

const EMPTY = { name: '', username: '', email: '', password: '', role: 'staff', permissions: [], is_active: true }

// اختيارات جاهزة بتعلّم على الصلاحيات، وبعدها تقدر تزوّد أو تشيل
const PRESETS = [
  { ar: 'استقبال', en: 'Reception', keys: ['bookings', 'customers', 'reminders', 'workOrders', 'quotations', 'invoices'] },
  { ar: 'فني', en: 'Technician', keys: ['workOrders', 'inspections', 'technicians'] },
  { ar: 'محاسب', en: 'Accountant', keys: ['invoices', 'accounting', 'parts', 'reports'] },
  { ar: 'مسؤول الموقع', en: 'Website editor', keys: ['website'] },
]
const GROUPS = [['work', 'الشغل اليومي', 'Daily work'], ['money', 'المخزون والفلوس', 'Stock and money'], ['site', 'الموقع والمتابعة', 'Website and oversight']]

export default function UsersPanel({ onNavigate }) {
  const { t, i18n } = useTranslation()
  const isAr = i18n.language === 'ar'
  const tr = (ar, en) => (isAr ? ar : en)
  const [state, setState] = useState('loading')
  const [data, setData] = useState(null)
  const [form, setForm] = useState(null) // null = الفورم مقفول، ومعاه id في التعديل
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  const load = useCallback(
    () => api.get('/admin/users/').then((r) => { setData(r.data); setState('ready') }).catch(() => setState('error')),
    [],
  )
  useEffect(() => { load() }, [load])

  const open = (user) => {
    setErrors({})
    setForm(user ? { ...EMPTY, ...user, password: '' } : EMPTY)
  }
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const toggle = (key) =>
    set({ permissions: form.permissions.includes(key) ? form.permissions.filter((k) => k !== key) : [...form.permissions, key] })

  const failed = (err) => {
    const body = err?.response?.data
    if (body?.errors) setErrors(body.errors)
    else showToast(body?.detail || tr('مش قادرين نحفظ، جرّب تاني', 'Could not save, try again'), 'error')
  }

  const submit = async (e) => {
    e.preventDefault()
    if (form.role === 'admin' && data.users.find((u) => u.id === form.id)?.role !== 'admin'
      && !await askConfirm(tr('المدير بيشوف ويعدّل كل حاجة، ويقدر يضيف ويحذف مستخدمين.', 'An admin sees and edits everything, and can add and delete users.'),
        { title: tr('تديله صلاحيات المدير؟', 'Give full admin access?'), confirmLabel: tr('أيوه، مدير', 'Yes, make admin') })) return
    setSaving(true)
    setErrors({})
    const { name, username, email, password, role, permissions, is_active } = form
    const body = { name, username, email, role, is_active, ...(role === 'staff' ? { permissions } : {}), ...(password ? { password } : {}) }
    try {
      await (form.id ? api.patch(`/admin/users/${form.id}/`, body) : api.post('/admin/users/', body))
      showToast(form.id ? tr('التعديلات اتحفظت', 'Changes saved') : tr('المستخدم اتضاف. ابعتله اسم المستخدم وكلمة المرور.', 'User added. Send them the username and password.'))
      setForm(null)
      load()
    } catch (err) {
      failed(err)
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!await askConfirm(tr(`«${form.username}» مش هيقدر يدخل اللوحة تاني. الشغل اللي سجّله هيفضل موجود.`, `“${form.username}” can no longer sign in. The work they recorded stays.`),
      { title: tr('حذف المستخدم؟', 'Delete this user?'), confirmLabel: tr('حذف', 'Delete'), tone: 'danger' })) return
    try {
      await api.delete(`/admin/users/${form.id}/`)
      showToast(tr('المستخدم اتحذف', 'User deleted'))
      setForm(null)
      load()
    } catch (err) {
      failed(err)
    }
  }

  if (state === 'loading') return <p className="mt-8 text-slate-500 dark:text-slate-400">{t('admin.loading')}</p>
  if (state === 'error') return <p className="mt-8 text-red-700 dark:text-red-400">{t('admin.error')}</p>

  const label = Object.fromEntries(data.permissions.map((p) => [p.key, isAr ? p.ar : p.en]))
  const errorsOf = (key) => (errors[key] || []).map((x) => (
    <span key={x.code} role="alert" className="text-sm text-red-700 dark:text-red-400">{errorText(x, isAr ? 'ar' : 'en', data.password_min_length)}</span>
  ))
  const badge = 'rounded-full px-2.5 py-0.5 text-xs font-bold'

  return (
    <div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] text-sm text-slate-600 dark:text-slate-400">
          {tr('كل واحد يدخل اللوحة بحسابه، ويشوف الأقسام اللي تختارها له بس.', 'Everyone signs in with their own account and sees only the sections you choose.')}
        </p>
        <button type="button" onClick={() => open(null)} className={drawerBtn.primary}>{tr('إضافة مستخدم', 'Add user')}</button>
      </div>

      <ul className="mt-6 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {data.users.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            <div className="min-w-0 flex-1 basis-60">
              <p className="flex flex-wrap items-center gap-2 font-bold">
                <span dir="auto">{u.name}</span>
                <span className={`${badge} ${u.role === 'admin' ? 'bg-plate-100 text-plate-800 dark:bg-plate-900 dark:text-plate-100' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
                  {u.is_owner ? tr('صاحب الموقع', 'Owner') : u.role === 'admin' ? tr('مدير', 'Admin') : tr('موظف', 'Staff')}
                </span>
                {!u.is_active && <span className={`${badge} bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200`}>{tr('موقوف', 'Disabled')}</span>}
              </p>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400"><bdi dir="ltr">{u.username}</bdi> · <bdi dir="ltr" className="break-all">{u.email}</bdi></p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                {u.role === 'admin' ? tr('كل الأقسام', 'All sections') : u.permissions.map((k) => label[k]).join(tr('، ', ', ')) || tr('من غير أقسام', 'No sections')}
              </p>
            </div>
            {u.is_me
              ? <button type="button" onClick={() => onNavigate('account')} className={drawerBtn.secondary}>{tr('حسابي', 'My account')}</button>
              : !u.is_owner && <button type="button" onClick={() => open(u)} aria-label={`${tr('تعديل', 'Edit')} ${u.name}`} className={drawerBtn.secondary}>{tr('تعديل', 'Edit')}</button>}
          </li>
        ))}
      </ul>

      <Drawer
        open={form !== null}
        onClose={() => setForm(null)}
        title={form?.id ? tr('تعديل مستخدم', 'Edit user') : tr('إضافة مستخدم', 'Add user')}
        onSubmit={submit}
        footer={
          <>
            <button type="submit" disabled={saving} className={drawerBtn.primary}>{saving ? tr('جاري الحفظ...', 'Saving...') : tr('حفظ', 'Save')}</button>
            <button type="button" onClick={() => setForm(null)} className={drawerBtn.secondary}>{tr('إلغاء', 'Cancel')}</button>
            {form?.id && <button type="button" onClick={remove} className={drawerBtn.danger}>{tr('حذف', 'Delete')}</button>}
          </>
        }
      >
        {form && (
          <div className="grid gap-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr('الاسم', 'Name')}>
                <input className={fieldClass} value={form.name} autoComplete="off" onChange={(e) => set({ name: e.target.value })} />
                {errorsOf('name')}
              </Field>
              <Field label={tr('اسم المستخدم', 'Username')} required hint={tr('بيدخل بيه اللوحة: حروف وأرقام من غير مسافات', 'Used to sign in: letters and numbers, no spaces')}>
                <input className={fieldClass} dir="ltr" value={form.username} autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(e) => set({ username: e.target.value })} />
                {errorsOf('username')}
              </Field>
              <Field label={tr('الإيميل', 'Email')} required hint={tr('لو نسي كلمة المرور، الكود بيروح عليه', 'Password reset codes go here')}>
                <input className={fieldClass} dir="ltr" type="email" value={form.email} autoComplete="off" onChange={(e) => set({ email: e.target.value })} />
                {errorsOf('email')}
              </Field>
              <Field
                label={form.id ? tr('كلمة مرور جديدة', 'New password') : tr('كلمة المرور', 'Password')}
                required={!form.id}
                hint={form.id
                  ? tr('سيبها فاضية لو مش هتغيّرها. تغييرها بيخرّجه من كل أجهزته.', 'Leave empty to keep it. Changing it signs them out everywhere.')
                  : tr(`${data.password_min_length} حروف على الأقل، ومش أرقام بس`, `At least ${data.password_min_length} characters, not only digits`)}
              >
                <input className={fieldClass} dir="ltr" value={form.password} autoComplete="new-password" autoCapitalize="none" spellCheck={false} onChange={(e) => set({ password: e.target.value })} />
                {errorsOf('password')}
              </Field>
            </div>

            <fieldset>
              <legend className="text-sm font-semibold">{tr('نوع الحساب', 'Account type')}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {[['staff', tr('موظف', 'Staff'), tr('الأقسام اللي تختارها بس', 'Only the sections you choose')],
                  ['admin', tr('مدير', 'Admin'), tr('كل حاجة، وإضافة مستخدمين', 'Everything, and adding users')]].map(([value, title, note]) => (
                  <label key={value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-300 p-3 has-checked:border-plate-600 has-checked:bg-plate-50 dark:border-slate-700 dark:has-checked:bg-slate-800">
                    <input type="radio" name="role" className="mt-1" checked={form.role === value} onChange={() => set({ role: value })} />
                    <span><span className="block text-sm font-bold">{title}</span><span className="text-sm text-slate-600 dark:text-slate-400">{note}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>

            {form.role === 'staff' && (
              <fieldset>
                <legend className="text-sm font-semibold">{tr('الأقسام اللي يقدر يدخلها', 'Sections they can open')}</legend>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-sm text-slate-600 dark:text-slate-400">{tr('اختيار سريع:', 'Quick pick:')}</span>
                  {PRESETS.map((p) => (
                    <button key={p.en} type="button" onClick={() => set({ permissions: p.keys })}
                      className="min-h-10 rounded-full border border-slate-300 px-3 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
                      {isAr ? p.ar : p.en}
                    </button>
                  ))}
                </div>
                {errorsOf('permissions')}
                {GROUPS.map(([group, ar, en]) => (
                  <div key={group} className="mt-4">
                    <p className="text-sm font-bold">{tr(ar, en)}</p>
                    <div className="mt-1 grid sm:grid-cols-2">
                      {data.permissions.filter((p) => p.group === group).map((p) => (
                        <label key={p.key} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                          <input type="checkbox" className="h-5 w-5 shrink-0" checked={form.permissions.includes(p.key)} onChange={() => toggle(p.key)} />
                          {label[p.key]}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </fieldset>
            )}

            {form.id && (
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700">
                <input type="checkbox" className="h-5 w-5 shrink-0" checked={form.is_active} onChange={(e) => set({ is_active: e.target.checked })} />
                <span><b>{tr('الحساب شغال', 'Account is active')}</b><span className="block text-slate-600 dark:text-slate-400">{tr('شيل العلامة لو عايز توقفه من غير ما تحذفه', 'Untick to block sign-in without deleting')}</span></span>
              </label>
            )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
