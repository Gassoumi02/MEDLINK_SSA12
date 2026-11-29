import { useId } from 'react';
import { format, isToday, parseISO } from 'date-fns';
import { motion } from 'framer-motion';
import { cn } from './cn';
import { spring } from './motion';

/** Horizontal day picker (Calendar week strip). `days` are "yyyy-MM-dd". */
export function DateStrip({
  days,
  value,
  onChange,
  label = 'Choose a day',
  className,
}: {
  days: string[];
  value: string | undefined;
  onChange: (day: string) => void;
  label?: string;
  className?: string;
}) {
  const uid = useId();
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = days.indexOf(value ?? '');
    const next = days[Math.min(days.length - 1, Math.max(0, i + (e.key === 'ArrowRight' ? 1 : -1)))];
    if (next) {
      onChange(next);
      (e.currentTarget.querySelector(`[data-day="${next}"]`) as HTMLElement | null)?.focus();
    }
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('no-scrollbar -mx-1 flex snap-x gap-1 overflow-x-auto px-1 py-1', className)}
    >
      {days.map((day) => {
        const d = parseISO(day);
        const selected = day === value;
        const today = isToday(d);
        return (
          <button
            key={day}
            type="button"
            role="radio"
            data-day={day}
            aria-checked={selected}
            aria-label={format(d, 'EEEE d MMMM')}
            tabIndex={selected || (!value && today) ? 0 : -1}
            onClick={() => onChange(day)}
            className={cn(
              'relative flex min-w-[52px] flex-1 snap-start flex-col items-center gap-1 rounded-[14px] px-1 pb-2.5 pt-2 transition-colors',
              !selected && 'hover:bg-[var(--fill)]',
            )}
          >
            <span className={cn('text-caption font-semibold', selected ? 'text-label' : today ? 'text-[var(--red-ink)]' : 'text-label-2')}>
              {today ? 'Today' : format(d, 'EEE')}
            </span>
            <span className="relative flex h-10 w-10 items-center justify-center">
              {selected && (
                <motion.span layoutId={`datestrip-${uid}`} transition={spring} className="absolute inset-0 rounded-full bg-[var(--select-fill)]" />
              )}
              <span className={cn('tabular relative text-[19px] font-semibold', selected ? 'text-white' : today ? 'text-[var(--red-ink)]' : 'text-label')}>
                {format(d, 'd')}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
