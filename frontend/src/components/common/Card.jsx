export function Card({
  title,
  subtitle,
  action,
  children,
  className = '',
  bodyClassName = 'p-5 sm:p-6',
}) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-[#E5E7EB] bg-white shadow-[0_1px_4px_rgba(20,83,45,0.05)] ${className}`}
    >
      {(title || subtitle || action) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E7EB] px-5 py-4 sm:px-6">
          <div>
            {title && <h2 className="text-base font-bold text-[#1F2937]">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
          </div>
          {action && <div className="min-w-0 max-w-full">{action}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
