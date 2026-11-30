import { Minus, Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from './cn';

/** Quantity stepper: − value + with a rolling number. */
export function Stepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  unit,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
  unit?: string;
  className?: string;
}) {
  const btn =
    'flex h-9 w-11 items-center justify-center text-label transition-colors hover:bg-[var(--fill)] active:bg-[var(--fill-strong)] disabled:opacity-30';
  return (
    <div className={cn('inline-flex items-center gap-3', className)}>
      <div role="group" aria-label={label} className="inline-flex items-center overflow-hidden rounded-[9px] bg-fill">
        <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={`Decrease ${label}`}>
          <Minus size={16} strokeWidth={2.5} />
        </button>
        <span className="h-5 w-px bg-separator" aria-hidden />
        <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={`Increase ${label}`}>
          <Plus size={16} strokeWidth={2.5} />
        </button>
      </div>
      <span className="inline-flex items-baseline gap-1.5">
        <span className="tabular relative inline-flex min-w-[1.2ch] justify-end overflow-hidden text-title" aria-live="polite">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={value} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={{ duration: 0.16 }}>
              {value}
            </motion.span>
          </AnimatePresence>
        </span>
        {unit && <span className="text-body text-label-2">{unit}</span>}
      </span>
    </div>
  );
}
