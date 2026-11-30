import { cn } from './cn';

/** Shimmering placeholder. Compose several to mirror the shape of the content that is loading. */
export function Skeleton({ className, rounded = 'rounded-md' }: { className?: string; rounded?: string }) {
  return <div className={cn('skeleton', rounded, className)} aria-hidden />;
}

/** A grouped list of skeleton rows. */
export function SkeletonList({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="overflow-hidden rounded-card bg-surface">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3.5">
          <Skeleton className="h-10 w-10" rounded="rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-6 w-12" rounded="rounded-full" />
        </div>
      ))}
    </div>
  );
}
