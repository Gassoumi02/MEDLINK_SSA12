import type { ReactNode } from 'react';
import { CircleCheck, Info, TriangleAlert, OctagonAlert } from 'lucide-react';
import { cn } from './cn';

type Tone = 'orange' | 'red' | 'green' | 'blue';

const icons: Record<Tone, ReactNode> = {
  orange: <TriangleAlert size={17} />,
  red: <OctagonAlert size={17} />,
  green: <CircleCheck size={17} />,
  blue: <Info size={17} />,
};

/** Inline banner on a tint: warnings (matching without donors), eligibility, outcomes. */
export function Notice({
  tone = 'orange',
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: Tone;
  title?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tone === 'orange' || tone === 'red' ? 'alert' : 'status'}
      className={cn('flex gap-3 rounded-control p-3.5', className)}
      style={{ background: `var(--${tone}-tint)` }}
    >
      <span className="mt-px shrink-0" style={{ color: `var(--${tone}-ink)` }} aria-hidden>
        {icon ?? icons[tone]}
      </span>
      <div className="min-w-0 flex-1 text-footnote text-label">
        {title && <p className="text-[15px] font-semibold leading-5" style={{ color: `var(--${tone}-ink)` }}>{title}</p>}
        {children && <div className={cn(title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
