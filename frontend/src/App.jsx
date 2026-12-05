import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router-dom'
import AdminDashboard from './admin/AdminDashboard'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import StickyBar from './components/StickyBar'
import { loadSiteInfo } from './utils/siteInfo'
import ToastHost from './components/Toast'
import SheetHost from './components/ActionSheet'
import Booking from './pages/Booking'
import Contact from './pages/Contact'
import ForgotPassword from './pages/ForgotPassword'
import Home from './pages/Home'
import Login from './pages/Login'
import NotFound from './pages/NotFound'
import PublicInvoice from './pages/PublicInvoice'
import PublicQuotation from './pages/PublicQuotation'
import { captureAttribution } from './utils/attribution'
import PublicInspection from './pages/PublicInspection'
import Services from './pages/Services'

const NO_FOOTER_PATHS = ['/login', '/forgot', '/admin', '/invoice', '/quote', '/inspection']
const TITLES = {
  '/': 'وهدان موتورز | ورشة صيانة سيارات',
  '/services': 'خدمات الورشة | وهدان موتورز',
  '/booking': 'احجز موعد صيانة | وهدان موتورز',
  '/contact': 'الموقع والتواصل | وهدان موتورز',
  '/admin': 'لوحة التحكم | وهدان موتورز',
  '/login': 'دخول | وهدان موتورز',
  '/forgot': 'نسيت كلمة المرور | وهدان موتورز',
}
const NO_BAR_PATHS = ['/login', '/forgot', '/admin', '/invoice', '/quote', '/inspection']
const NO_NAVBAR_PATHS = ['/login', '/forgot', '/invoice', '/quote', '/inspection']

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

  // البانر التجريبي ظاهر ومحركات البحث ممنوعة لحد ما "الموقع جاهز للنشر" يتشغّل
  const published = site?.published === true
  useEffect(() => {
    let tag = document.querySelector('meta[name="robots"]')
    if (published) {
      tag?.remove()
      return
    }
    if (!tag) {
      tag = document.createElement('meta')
      tag.name = 'robots'
      document.head.appendChild(tag)
    }
    tag.content = 'noindex, nofollow'
  }, [published])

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
      {!published && <div className="no-print w-full bg-amber-500 px-3 py-1.5 text-center text-[11px] font-bold leading-tight text-slate-950 sm:text-xs">
        نسخة تجريبية للعرض — البيانات كلها وهمية ومش بيانات الورشة الحقيقية
        <span className="mx-2 opacity-40">|</span>
        Demo preview — all data is sample data
      </div>}
      {!hideNavbar && (
        <div className={location.pathname.startsWith('/admin') ? 'contents lg:hidden' : 'contents'}>
          <Navbar theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
        </div>
      )}
      <main className="flex-1">
        <Routes>
          <Route path="/"          element={<Home />} />
          <Route path="/services"  element={<Services />} />
          <Route path="/booking"   element={<Booking />} />
          <Route path="/contact"   element={<Contact />} />
          <Route path="/admin"     element={<AdminDashboard theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />} />
          <Route path="/login"     element={<Login />} />
          <Route path="/forgot"    element={<ForgotPassword />} />
          <Route path="/invoice/:token" element={<PublicInvoice />} />
          <Route path="/quote/:token" element={<PublicQuotation />} />
          <Route path="/inspection/:token" element={<PublicInspection />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      {!hideFooter && <Footer />}
      {!hideBar && <StickyBar site={site} />}
      <ToastHost />
      <SheetHost />
    </div>
  )
}