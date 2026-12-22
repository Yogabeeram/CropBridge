import { Badge } from './Badge';

export function SectionHeading({
  eyebrow,
  title,
  description,
  align = 'left',
  action,
}) {
  const isCentered = align === 'center';

  return (
    <div
      className={`flex flex-col gap-4 ${
        isCentered
          ? 'mx-auto max-w-2xl items-center text-center'
          : 'md:flex-row md:items-end md:justify-between'
      }`}
    >
      <div className={isCentered ? 'space-y-3' : 'max-w-2xl space-y-2.5'}>
        {eyebrow && <Badge tone="mint">{eyebrow}</Badge>}
        <h2 className="text-2xl font-bold tracking-tight text-[#1F2937] sm:text-3xl">
          {title}
        </h2>
        {description && <p className="text-base text-gray-600">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
