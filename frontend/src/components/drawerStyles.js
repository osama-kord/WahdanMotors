// Buttons for the drawer footer, matching the rest of the admin.
export const drawerBtn = {
  primary: 'min-h-11 rounded-lg bg-signal-500 px-6 text-sm font-bold text-white hover:bg-signal-600 disabled:opacity-60',
  secondary: 'min-h-11 rounded-lg border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
  danger: 'ms-auto min-h-11 rounded-lg border border-red-300 px-4 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40',
}

// Inputs inside a drawer: 44px tall, and 16px text on phones so iOS doesn't zoom in.
export const fieldClass =
  'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-plate-500 focus:ring-2 focus:ring-plate-100 sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:focus:ring-plate-900'
