const TONE_CLASSES = {
  success: 'bg-[#F0FDF4] text-[#15803D] ring-[#15803D]/25',
  forest: 'bg-[#14532D] text-white ring-[#14532D]',
  mint: 'bg-[#F0FDF4] text-[#14532D] ring-[#BBF7D0]',
  cream: 'bg-[#F0FDF4] text-[#14532D] ring-[#BBF7D0]',
  warning: 'bg-amber-50 text-amber-800 ring-amber-600/20',
  danger: 'bg-red-50 text-red-700 ring-red-600/20',
  neutral: 'bg-gray-100 text-[#1F2937] ring-gray-300',
  info: 'bg-emerald-50 text-[#15803D] ring-[#15803D]/20',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${
        TONE_CLASSES[tone] || TONE_CLASSES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
