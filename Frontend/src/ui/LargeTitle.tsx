import type { ReactNode } from 'react';
import { cn } from './cn';

/** iOS large title: 34/41 bold, with an optional subtitle and trailing actions. */
export function LargeTitle({
  title,
  subtitle,
  actions,
  leading,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  leading?: ReactNode;
  className?: string;
}) {
  // The title stays on one line (it scales down a little on phones, then truncates); the actions sit
  // beside the title, and the subtitle gets the full width below, so a long site name never squeezes them.
  return (
    <header className={cn('mb-6 pt-2 lg:pt-4', className)}>
      {leading}
      <div className="flex items-center justify-between gap-3">
        <h1
          className="min-w-0 truncate text-large-title text-label max-sm:text-[length:clamp(28px,7.6vw,34px)] max-sm:leading-[1.2]"
          title={typeof title === 'string' ? title : undefined}
        >
          {title}
        </h1>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <p className="mt-1 text-body text-label-2 max-sm:line-clamp-2">{subtitle}</p>}
    </header>
  );
}
