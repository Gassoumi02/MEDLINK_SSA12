import { motion } from 'framer-motion';
import type { Slot } from '@/api/types';
import { formatTime } from '@/lib/format';
import { cn } from './cn';
import { itemVariants, listVariants } from './motion';

/** Time chips grouped into morning and afternoon, each showing the places left. Full slots are disabled. */
export function SlotGrid({
  slots,
  value,
  onChange,
  className,
}: {
  slots: Slot[];
  value: string | undefined;
  onChange: (slot: Slot) => void;
  className?: string;
}) {
  const groups = [
    { title: 'Morning', items: slots.filter((s) => Number(s.start.slice(11, 13)) < 12) },
    { title: 'Afternoon', items: slots.filter((s) => Number(s.start.slice(11, 13)) >= 12) },
  ].filter((g) => g.items.length > 0);

  return (
    <div className={cn('space-y-5', className)}>
      {groups.map((g) => (
        <div key={g.title}>
          <p className="mb-2 px-1 text-footnote font-medium text-label-2">{g.title}</p>
          <motion.div
            role="radiogroup"
            aria-label={`${g.title} slots`}
            variants={listVariants}
            initial="initial"
            animate="animate"
            className="grid grid-cols-3 gap-2 sm:grid-cols-4"
          >
            {g.items.map((s) => {
              const full = s.remaining <= 0;
              const selected = s.start === value;
              const time = formatTime(s.start);
              return (
                <motion.button
                  key={s.start}
                  variants={itemVariants}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${time}, ${full ? 'full' : `${s.remaining} ${s.remaining === 1 ? 'place' : 'places'} left`}`}
                  disabled={full}
                  whileTap={full ? undefined : { scale: 0.95 }}
                  onClick={() => onChange(s)}
                  className={cn(
                    'flex h-[54px] flex-col items-center justify-center rounded-control transition-colors duration-150',
                    selected
                      ? 'bg-[var(--select-fill)] text-white shadow-[0_4px_14px_color-mix(in_srgb,var(--select-glow)_35%,transparent)]'
                      : full
                        ? 'cursor-not-allowed bg-fill text-label-3'
                        : 'bg-fill text-label hover:bg-[var(--fill-strong)]',
                  )}
                >
                  <span className={cn('tabular text-[16px] font-semibold leading-5', full && 'line-through decoration-1')}>{time}</span>
                  <span className={cn('text-[11px] font-medium leading-4', selected ? 'text-white/85' : full ? 'text-label-3' : s.remaining === 1 ? 'text-[var(--orange-ink)]' : 'text-label-2')}>
                    {full ? 'Full' : `${s.remaining} left`}
                  </span>
                </motion.button>
              );
            })}
          </motion.div>
        </div>
      ))}
    </div>
  );
}
