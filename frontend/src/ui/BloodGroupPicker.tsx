import { motion } from 'framer-motion';
import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';
import { cn } from './cn';

/** The 8 blood groups as big pills (radio group). `md` suits sheets and forms, `lg` the onboarding. */
export function BloodGroupPicker({
  value,
  onChange,
  ariaLabel = 'Blood type',
  size = 'lg',
  className,
}: {
  value: BloodGroup | undefined;
  onChange: (g: BloodGroup) => void;
  ariaLabel?: string;
  size?: 'md' | 'lg';
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn('grid grid-cols-4', size === 'lg' ? 'gap-2.5' : 'gap-2', className)}>
      {BLOOD_GROUPS.map((g) => {
        const selected = g === value;
        return (
          <motion.button
            key={g}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={g}
            whileTap={{ scale: 0.94 }}
            onClick={() => onChange(g)}
            className={cn(
              'tabular flex items-center justify-center font-bold tracking-tight transition-colors duration-150',
              size === 'lg' ? 'h-[68px] rounded-[18px] text-[24px]' : 'h-12 rounded-control text-[18px]',
              selected ? 'text-white shadow-[0_6px_18px_color-mix(in_srgb,var(--pink)_40%,transparent)]' : 'bg-fill text-label hover:bg-[var(--fill-strong)]',
            )}
            style={selected ? { background: 'var(--pink-fill)' } : undefined}
          >
            {g.replace('-', '−')}
          </motion.button>
        );
      })}
    </div>
  );
}
