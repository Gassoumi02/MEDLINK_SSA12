import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from './cn';
import { spring } from './motion';

/** iOS toggle with a label and an optional hint, as one row. The whole row is the hit target. */
export function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={cn('flex items-center justify-between gap-4', disabled && 'opacity-50', className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="block text-body text-label">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="mt-0.5 text-footnote text-label-2">
            {hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="relative h-[31px] w-[51px] shrink-0 rounded-full p-[2px] transition-colors duration-200"
        style={{ background: checked ? 'var(--green)' : 'var(--fill-strong)' }}
      >
        <motion.span
          className="block h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_3px_1px_rgba(0,0,0,0.06)]"
          animate={{ x: checked ? 20 : 0 }}
          transition={spring}
          initial={false}
        />
      </button>
    </div>
  );
}
