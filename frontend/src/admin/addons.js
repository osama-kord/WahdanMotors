import { createContext, useContext } from 'react'

// مفاتيح الميزات: الحملات والإضافات. الافتراضي كله مقفول لحد ما الحالة توصل من السيرفر.
// catalog بييجي من /admin/addons/ فيه الاسم والوصف بالعربي والإنجليزي لكل إضافة.
export const OFF = {
  campaigns: false,
  quotations: false,
  inspections: false,
  technicians: false,
  accounting: false,
  warranty: false,
  stats: false,
  audit: false,
}
export const AddonsContext = createContext({ addons: OFF, catalog: [], reload: () => {} })
export const useAddons = () => useContext(AddonsContext)
