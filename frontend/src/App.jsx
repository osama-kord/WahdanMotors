import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Route, Routes, useLocation } from 'react-router-dom'
import AdminDashboard from './admin/AdminDashboard'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Booking from './pages/Booking'
import Contact from './pages/Contact'
import Favorites from './pages/Favorites'
import Home from './pages/Home'
import ForgotPassword from './pages/ForgotPassword'
import Register from './pages/Register'
import Services from './pages/Services'

const NO_FOOTER_PATHS = ['/register', '/admin', '/forgot-password']
const NO_NAVBAR_PATHS = ['/register', '/forgot-password']

export default function App() {
  const { i18n } = useTranslation()
  const [theme, setTheme] = useState(localStorage.getItem('theme') || 'light')
  const location = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = i18n.language
    document.documentElement.dir = i18n.language === 'ar' ? 'rtl' : 'ltr'
  }, [i18n.language])

  const hideNavbar = NO_NAVBAR_PATHS.some((p) => location.pathname.startsWith(p))
  const hideFooter = NO_FOOTER_PATHS.some((p) => location.pathname.startsWith(p))

  return (
    <div className="min-h-screen bg-white text-slate-900 dark:bg-slate-950 dark:text-white flex flex-col">
      {!hideNavbar && (
        <Navbar theme={theme} onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
      )}
      <main className="flex-1">
        <Routes>
          <Route path="/"          element={<Home />} />
          <Route path="/services"  element={<Services />} />
          <Route path="/booking"   element={<Booking />} />
          <Route path="/contact"   element={<Contact />} />
          <Route path="/favorites" element={<Favorites />} />
          <Route path="/admin"     element={<AdminDashboard />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/register"  element={<Register />} />
        </Routes>
      </main>
      {!hideFooter && <Footer />}
    </div>
  )
}