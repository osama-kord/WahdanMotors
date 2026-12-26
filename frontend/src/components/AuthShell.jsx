import { Link } from 'react-router-dom'
import BrandLogo from './BrandLogo'

// الإطار المشترك لشاشات الدخول واسترجاع كلمة المرور
export default function AuthShell({ title, lead, homeLabel, children }) {
  return (
    <section className="flex min-h-[calc(100dvh-4rem)] justify-center bg-slate-50 px-4 pb-12 pt-10 sm:items-center sm:py-12 lg:min-h-screen dark:bg-slate-950">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center sm:mb-8">
          <Link to="/" aria-label={homeLabel}><BrandLogo size="lg" /></Link>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          <h1 className="text-2xl font-extrabold text-slate-950 dark:text-white">{title}</h1>
          {lead && <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{lead}</p>}
          {children}
        </div>
      </div>
    </section>
  )
}
