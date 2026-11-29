import type { ReactNode } from 'react';
import type { AppointmentStatus, BloodGroup, RequestStatus, Urgency } from '@/api/types';
import { cn } from './cn';

type Tone = 'red' | 'orange' | 'green' | 'blue' | 'indigo' | 'gray' | 'pink' | 'accent';

const toneStyle: Record<Tone, React.CSSProperties> = {
  red: { background: 'var(--red-tint)', color: 'var(--red-ink)' },
  pink: { background: 'var(--pink-tint)', color: 'var(--pink-ink)' },
  accent: { background: 'var(--accent-tint)', color: 'var(--accent-ink)' },
  orange: { background: 'var(--orange-tint)', color: 'var(--orange-ink)' },
  green: { background: 'var(--green-tint)', color: 'var(--green-ink)' },
  blue: { background: 'var(--blue-tint)', color: 'var(--blue-ink)' },
  indigo: { background: 'var(--indigo-tint)', color: 'var(--indigo-ink)' },
  gray: { background: 'var(--fill)', color: 'var(--label-2)' },
};

/** Generic tinted pill. */
export function Pill({ tone = 'gray', children, dot, className }: { tone?: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  return (
    <span
      className={cn('inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-semibold', className)}
      style={toneStyle[tone]}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

/** Blood group pill: red-tinted, bold, e.g. "O−". Uses a true minus sign for legibility. */
export function Badge({ group, size = 'md', className }: { group: BloodGroup; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const display = group.replace('-', '−');
  const sizes = {
    sm: 'h-[22px] min-w-[34px] px-2 text-caption',
    md: 'h-7 min-w-[42px] px-2.5 text-[14px]',
    lg: 'h-11 min-w-[64px] px-4 text-[20px]',
  };
  return (
    <span
      aria-label={`Blood group ${group}`}
      className={cn('tabular inline-flex items-center justify-center rounded-full font-bold tracking-tight', sizes[size], className)}
      style={toneStyle.red}
    >
      {display}
    </span>
  );
}

const urgencyTone: Record<Urgency, Tone> = { CRITICAL: 'red', HIGH: 'orange', NORMAL: 'gray' };
const urgencyLabel: Record<Urgency, string> = { CRITICAL: 'Critical', HIGH: 'High', NORMAL: 'Normal' };

export function UrgencyPill({ urgency, className }: { urgency: Urgency; className?: string }) {
  return (
    <Pill tone={urgencyTone[urgency]} dot={urgency !== 'NORMAL'} className={className}>
      {urgencyLabel[urgency]}
    </Pill>
  );
}

type AnyStatus = AppointmentStatus | RequestStatus | 'UP' | 'DOWN';
const statusMap: Record<AnyStatus, { tone: Tone; label: string }> = {
  BOOKED: { tone: 'blue', label: 'Booked' },
  COMPLETED: { tone: 'green', label: 'Completed' },
  CANCELLED: { tone: 'gray', label: 'Cancelled' },
  NO_SHOW: { tone: 'orange', label: 'No-show' },
  OPEN: { tone: 'blue', label: 'Open' },
  TO_VERIFY: { tone: 'orange', label: 'To verify' },
  FULFILLED: { tone: 'green', label: 'Fulfilled' },
  UP: { tone: 'green', label: 'Up' },
  DOWN: { tone: 'red', label: 'Down' },
};

export function StatusPill({ status, className }: { status: AnyStatus; className?: string }) {
  const s = statusMap[status] ?? { tone: 'gray' as Tone, label: status };
  return (
    <Pill tone={s.tone} className={className}>
      {s.label}
    </Pill>
  );
}
