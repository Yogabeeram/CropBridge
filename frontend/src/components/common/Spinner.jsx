export function Spinner({ size = 'md', label = 'Loading...' }) {
  const sizeClass =
    size === 'sm' ? 'h-4 w-4 border-2' : size === 'lg' ? 'h-8 w-8 border-3' : 'h-5 w-5 border-2';

  return (
    <span className="inline-flex items-center gap-2 text-sm text-gray-600" role="status">
      <span
        className={`animate-spin rounded-full border-[#E5E7EB] border-t-[#15803D] ${sizeClass}`}
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
