const ALERT_STYLES = {
  info: 'border-sky-200 bg-sky-50 text-sky-900',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  error: 'border-red-200 bg-red-50 text-red-900',
};

export function Alert({ variant = 'info', title, children, className = '' }) {
  return (
    <div
      role="alert"
      className={`rounded-lg border px-4 py-3 text-sm ${
        ALERT_STYLES[variant] || ALERT_STYLES.info
      } ${className}`}
    >
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
    </div>
  );
}
