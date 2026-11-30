import { useId, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { cn } from './cn';
import { spring } from './motion';

export interface Segment<T extends string> {
  value: T;
  label: ReactNode;
}

/** iOS segmented control with a sliding thumb. Arrow keys move the selection. */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  ariaLabel,
  className,
  size = 'md',
}: {
  segments: Array<Segment<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  size?: 'sm' | 'md';
}) {
  const id = useId();
  const index = segments.findIndex((s) => s.value === value);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const next = (index + (e.key === 'ArrowRight' ? 1 : -1) + segments.length) % segments.length;
    const seg = segments[next];
    if (seg) onChange(seg.value);
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn('relative inline-flex rounded-[9px] bg-fill p-[2px]', className)}
    >
      {segments.map((s) => {
        const selected = s.value === value;
        return (
          <button
            key={s.value}
            role="tab"
            type="button"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(s.value)}
            className={cn(
              'relative z-0 flex-1 whitespace-nowrap rounded-[7px] px-4 font-medium transition-colors',
              size === 'sm' ? 'h-7 text-footnote' : 'h-8 text-[14px]',
              selected ? 'text-label' : 'text-label-2 hover:text-label',
            )}
          >
            {selected && (
              <motion.span
                layoutId={`seg-${id}`}
                transition={spring}
                className="absolute inset-0 -z-10 rounded-[7px] bg-[var(--seg-thumb)] shadow-[0_3px_8px_rgba(0,0,0,0.12),0_3px_1px_rgba(0,0,0,0.04)]"
              />
            )}
            {s.label}
          </button>
        );
      })}
    </div>
  );
}
