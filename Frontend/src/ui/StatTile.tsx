import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from './cn';

/** Big tabular number with a caption and an optional trend. */
export function StatTile({
  value,
  label,
  unit,
  trend,
  icon,
  tone = 'blue',
  className,
}: {
  value: ReactNode;
  label: ReactNode;
  unit?: ReactNode;
  /** Positive = up (green), negative = down (red). */
  trend?: { value: number; label?: string };
  icon?: ReactNode;
  tone?: 'blue' | 'pink' | 'green' | 'orange' | 'red' | 'indigo' | 'accent';
  className?: string;
}) {
  const up = (trend?.value ?? 0) >= 0;
  return (
    <div className={cn('flex flex-col justify-between rounded-card bg-surface p-4 lg:p-5', className)}>
      <div className="flex items-center gap-2 text-footnote font-semibold" style={{ color: `var(--${tone}-ink)` }}>
        {icon}
        <span>{label}</span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="tabular text-[34px] font-bold leading-[41px] tracking-tight text-label">{value}</span>
        {unit && <span className="text-body font-medium text-label-2">{unit}</span>}
      </div>
      {trend && (
        <div className="mt-1 flex items-center gap-1 text-footnote" style={{ color: up ? 'var(--green-ink)' : 'var(--red-ink)' }}>
          {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
          <span className="tabular font-medium">
            {up ? '+' : ''}
            {trend.value}
          </span>
          {trend.label && <span className="text-label-2">{trend.label}</span>}
        </div>
      )}
    </div>
  );
}
