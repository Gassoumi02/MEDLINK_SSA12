import type { ReactNode } from 'react';
import { RotateCw, TriangleAlert } from 'lucide-react';
import { cn } from './cn';
import { Button } from './Button';

/** Icon + one sentence + an optional action. */
export function EmptyState({
  icon,
  title,
  message,
  action,
  tone = 'var(--label-3)',
  className,
}: {
  icon: ReactNode;
  title: ReactNode;
  message?: ReactNode;
  action?: ReactNode;
  tone?: string;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center rounded-card bg-surface px-6 py-10 text-center', className)}>
      <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-fill" style={{ color: tone }} aria-hidden>
        {icon}
      </div>
      <p className="text-headline text-label">{title}</p>
      {message && <p className="mt-1 max-w-[36ch] text-callout text-label-2">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Inline error state for a failed query, with a retry. */
export function ErrorState({ message, onRetry, className }: { message: ReactNode; onRetry?: () => void; className?: string }) {
  return (
    <EmptyState
      className={className}
      icon={<TriangleAlert size={24} />}
      tone="var(--orange)"
      title="This didn’t load"
      message={message}
      action={
        onRetry && (
          <Button variant="tinted" size="sm" icon={<RotateCw size={14} />} onClick={onRetry}>
            Try again
          </Button>
        )
      }
    />
  );
}
