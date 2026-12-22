const VARIANT_CLASSES = {
  primary:
    'bg-[#15803D] text-white shadow-sm hover:bg-[#14532D] hover:shadow focus-visible:ring-[#15803D]',
  secondary:
    'border border-[#BBF7D0] bg-[#F0FDF4] text-[#14532D] hover:bg-[#DCFCE7] focus-visible:ring-[#15803D]',
  outline:
    'border border-[#E5E7EB] bg-white text-[#1F2937] hover:border-[#15803D] hover:bg-[#F0FDF4] hover:text-[#14532D] focus-visible:ring-[#15803D]',
  ghost:
    'bg-transparent text-[#1F2937] hover:bg-[#F0FDF4] hover:text-[#15803D] focus-visible:ring-[#15803D]',
  danger:
    'bg-red-600 text-white shadow-sm hover:bg-red-700 focus-visible:ring-red-600',
};

const SIZE_CLASSES = {
  sm: 'px-3.5 py-1.5 text-xs sm:text-sm',
  md: 'px-4 py-2.5 text-sm',
  lg: 'px-6 py-3 text-base',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  disabled = false,
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
