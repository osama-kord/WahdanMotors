// One rule for every admin form: on mobile the action row stays pinned to the bottom of the
// screen while its form is in view; on desktop it sits at the end of the form.
export default function FormActions({ children, className = '' }) {
  return (
    <div
      data-form-actions
      className={`sticky bottom-3 z-20 flex flex-wrap items-center gap-2 max-lg:mb-14 max-lg:rounded-2xl max-lg:border max-lg:border-slate-200 max-lg:bg-white/95 max-lg:p-2 max-lg:shadow-lg max-lg:backdrop-blur lg:static dark:max-lg:border-slate-700 dark:max-lg:bg-slate-900/95 ${className}`}
    >
      {children}
    </div>
  )
}
