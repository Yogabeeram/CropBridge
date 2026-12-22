export function StatCard({ label, value, helper, icon: Icon, trend }) {
  return (
    <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-[0_1px_4px_rgba(20,83,45,0.05)] transition-colors hover:border-[#BBF7D0]">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#1F2937] sm:text-3xl">
            {value}
          </p>
        </div>
        {Icon && (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
      {(helper || trend) && (
        <div className="mt-3 flex items-center gap-2 text-xs">
          {trend && (
            <span className="rounded-md bg-[#F0FDF4] px-2 py-0.5 font-semibold text-[#15803D]">
              {trend}
            </span>
          )}
          {helper && <span className="text-gray-500">{helper}</span>}
        </div>
      )}
    </div>
  );
}
