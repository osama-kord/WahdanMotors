import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router-dom'
import AdminDashboard from './admin/AdminDashboard'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import StickyBar from './components/StickyBar'
import { loadSiteInfo } from './utils/siteInfo'
import ToastHost from './components/Toast'
import Booking from './pages/Booking'
import Contact from './pages/Contact'
import Home from './pages/Home'
import Login from './pages/Login'
import PublicInvoice from './pages/PublicInvoice'
import Services from './pages/Services'

const NO_FOOTER_PATHS = ['/login', '/admin', '/invoice']
const NO_BAR_PATHS = ['/login', '/admin', '/invoice']
const NO_NAVBAR_PATHS = ['/login', '/invoice']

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
      {!published && <div className="w-full bg-amber-500 px-3 py-1.5 text-center text-[11px] font-bold leading-tight text-slate-950 sm:text-xs">
        نسخة تجريبية للعرض — البيانات كلها وهمية ومش بيانات الورشة الحقيقية
        <span className="mx-2 opacity-40">|</span>
        Demo preview — all data is sample data
      </div>}
      {!hideNavbar && (
        <Navbar theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
      )}
      <main className="flex-1">
        <Routes>
          <Route path="/"          element={<Home />} />
          <Route path="/services"  element={<Services />} />
          <Route path="/booking"   element={<Booking />} />
          <Route path="/contact"   element={<Contact />} />
          <Route path="/admin"     element={<AdminDashboard />} />
          <Route path="/login"     element={<Login />} />
          <Route path="/invoice/:token" element={<PublicInvoice />} />
        </Routes>
      </main>
      {!hideFooter && <Footer />}
      {!hideBar && <StickyBar site={site} />}
      <ToastHost />
    </div>
  )
}