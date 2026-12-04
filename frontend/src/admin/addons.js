import { createContext, useContext } from 'react'

// الوضع البسيط: حالة الإضافات (مقايسات، فحص، فنيين، حسابات، ضمان). الافتراضي كله مقفول لحد ما الحالة توصل.
export const OFF = { quotations: false, inspections: false, technicians: false, accounting: false, warranty: false, stats: false, audit: false }
export const AddonsContext = createContext({ addons: OFF, reload: () => {} })
export const useAddons = () => useContext(AddonsContext)
