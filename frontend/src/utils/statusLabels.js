// أسماء الحالات بالإنجليزي. الـ API بيرجّع عربي بس، فبنترجم من الـ status نفسه.
const WORK_ORDER_EN = {
  draft: 'Draft', open: 'Open', in_progress: 'In progress', waiting_parts: 'Waiting for parts',
  done: 'Done', delivered: 'Delivered', cancelled: 'Cancelled',
}
const INVOICE_EN = { draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void' }

export const workOrderStatusText = (o, lang) =>
  (lang === 'ar' ? o.status_label : WORK_ORDER_EN[o.status] || o.status_label)
export const invoiceStatusText = (i, lang) =>
  (lang === 'ar' ? i.status_label : INVOICE_EN[i.status] || i.status_label)
