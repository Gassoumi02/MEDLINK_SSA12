import { useEffect, useRef, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { cn, spring } from '@/ui';

/** Multi-step progress: a bar in the role accent and the step names; finished steps can be revisited. */
export function Progress({ steps, step, onJump }: { steps: readonly string[]; step: number; onJump: (i: number) => void }) {
  const pct = ((step + 1) / steps.length) * 100;
  return (
    <nav aria-label="Sign-up progress" className="mb-7">
      <div
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={steps.length}
        aria-valuenow={step + 1}
        aria-valuetext={`Step ${step + 1} of ${steps.length}: ${steps[step]}`}
        aria-label="Progress"
        className="h-1.5 overflow-hidden rounded-full bg-fill"
      >
        <motion.div className="h-full rounded-full bg-[var(--accent-fill)]" initial={false} animate={{ width: `${pct}%` }} transition={spring} />
      </div>
      <ol className="mt-2.5 grid gap-1" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map((s, i) => {
          const done = i < step;
          const current = i === step;
          const content = (
            <>
              {done && <Check size={12} strokeWidth={3} className="shrink-0 text-[var(--green-ink)]" aria-hidden />}
              <span className="truncate">{s}</span>
              {done && <span className="sr-only">, done</span>}
            </>
          );
          return (
            <li
              key={s}
              aria-current={current ? 'step' : undefined}
              className={cn('min-w-0 text-[12px] leading-4 sm:text-footnote', i > 0 && 'text-center', i === steps.length - 1 && 'text-right')}
            >
              {done ? (
                <button
                  type="button"
                  onClick={() => onJump(i)}
                  className="inline-flex max-w-full items-center gap-1 rounded-md text-label-2 hover:text-label"
                  aria-label={`${s}, done. Go back to this step`}
                >
                  {content}
                </button>
              ) : (
                <span className={cn('inline-flex max-w-full items-center gap-1', current ? 'font-semibold text-label' : 'text-label-2')}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function StepHeading({ title, children, force }: { title: string; children?: ReactNode; force?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // Move focus to the new step's title, so keyboard and screen-reader users start at the top of it.
  useEffect(() => {
    if (force || (document.activeElement && document.activeElement !== document.body)) ref.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="mb-6 px-1">
      <h1 ref={ref} tabIndex={-1} className="text-[28px] font-bold leading-[34px] tracking-[-0.02em] text-label outline-none">
        {title}
      </h1>
      {children && <p className="mt-2 text-body text-label-2">{children}</p>}
    </div>
  );
}

export function ReviewRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[48px] items-center justify-between gap-4 px-4 py-2.5">
      <dt className="shrink-0 text-body text-label">{label}</dt>
      <dd className="min-w-0 text-right text-body text-label-2">{children}</dd>
    </div>
  );
}

export function EditLink({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="rounded-md text-footnote font-medium text-[var(--blue-ink)] hover:opacity-80">
      Edit
    </button>
  );
}
