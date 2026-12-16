import { Suspense, lazy, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router-dom'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import StickyBar from './components/StickyBar'
import { loadSiteInfo } from './utils/siteInfo'
import ToastHost from './components/Toast'
import SheetHost from './components/ActionSheet'
import Booking from './pages/Booking'
import Contact from './pages/Contact'
import Home from './pages/Home'
import NotFound from './pages/NotFound'
import { captureAttribution } from './utils/attribution'
import Services from './pages/Services'
import OffersPage from './pages/OffersPage'

// لوحة التحكم والصفحات اللي بتتفتح من لينك (فاتورة/مقايسة/فحص) بتتحمّل لما تتطلب بس،
// عشان زائر الموقع العادي ما ينزّلش كود لوحة التحكم كله.
const AdminDashboard = lazy(() => import('./admin/AdminDashboard'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const PublicInvoice = lazy(() => import('./pages/PublicInvoice'))
const PublicQuotation = lazy(() => import('./pages/PublicQuotation'))
const PublicInspection = lazy(() => import('./pages/PublicInspection'))

function PageLoading() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-live="polite">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-signal-500 border-t-transparent" />
    </div>
  )
}

const NO_FOOTER_PATHS = ['/forgot', '/admin', '/invoice', '/quote', '/inspection']
const TITLES = {
  '/': 'وهدان موتورز | مركز صيانة سيارات',
  '/services': 'خدمات المركز | وهدان موتورز',
  '/offers': 'العروض | وهدان موتورز',
  '/booking': 'احجز موعد صيانة | وهدان موتورز',
  '/contact': 'الموقع والتواصل | وهدان موتورز',
  '/admin': 'لوحة التحكم | وهدان موتورز',
  '/forgot': 'نسيت كلمة المرور | وهدان موتورز',
}
const NO_BAR_PATHS = ['/forgot', '/admin', '/invoice', '/quote', '/inspection']
const NO_NAVBAR_PATHS = ['/forgot', '/invoice', '/quote', '/inspection']

export default function App() {
  const { i18n } = useTranslation()
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light')
  const location = useLocation()
  const [site, setSite] = useState(null)

  useEffect(() => {
    let alive = true
    const load = () => loadSiteInfo(i18n.language === 'ar' ? 'ar' : 'en').then((d) => alive && setSite(d))
    load()
    window.addEventListener('site-info-change', load)
    return () => {
      alive = false
      window.removeEventListener('site-info-change', load)
    }
  }, [i18n.language])

  // لينك الحملة ممكن يفتح الرئيسية أو الخدمات مش الحجز، فبنحفظ المصدر أول ما يوصل ونستخدمه وقت الحجز
  useEffect(() => { captureAttribution(location.search) }, [location.search])

  // العنوان بيتغيّر مع كل صفحة (السيرفر بيحطه في أول تحميل)
  useEffect(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/'
    const known = TITLES[path] || (path.startsWith('/invoice/') ? 'فاتورة | وهدان موتورز' : path.startsWith('/quote/') ? 'مقايسة | وهدان موتورز' : path.startsWith('/inspection/') ? 'تقرير فحص | وهدان موتورز' : null)
    document.title = known || 'الصفحة مش موجودة | وهدان موتورز'
  }, [location.pathname])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = i18n.language
    document.documentElement.dir = i18n.language === 'ar' ? 'rtl' : 'ltr'
  }, [i18n.language])

  const hideNavbar = NO_NAVBAR_PATHS.some((p) => location.pathname.startsWith(p))
  const hideBar = NO_BAR_PATHS.some((p) => location.pathname.startsWith(p))
  const hideFooter = NO_FOOTER_PATHS.some((p) => location.pathname.startsWith(p))

  return (
    <div className={`min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-white flex flex-col ${hideBar ? '' : 'pb-14 md:pb-0'}`}>
      {!hideNavbar && (
        <div className={location.pathname.startsWith('/admin') ? 'contents lg:hidden' : 'contents'}>
          <Navbar theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
        </div>
      )}
      <main className="flex-1">
        <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/"          element={<Home />} />
          <Route path="/services"  element={<Services />} />
          <Route path="/offers"    element={<OffersPage />} />
          <Route path="/booking"   element={<Booking />} />
          <Route path="/contact"   element={<Contact />} />
          <Route path="/admin"     element={<AdminDashboard theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />} />
          <Route path="/forgot"    element={<ForgotPassword />} />
          <Route path="/invoice/:token" element={<PublicInvoice />} />
          <Route path="/quote/:token" element={<PublicQuotation />} />
          <Route path="/inspection/:token" element={<PublicInspection />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      {!hideFooter && <Footer />}
      {!hideBar && <StickyBar site={site} />}
      <ToastHost />
      <SheetHost />
    </div>
  )
}