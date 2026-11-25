import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padded?: boolean;
  /** Lifted cards carry the soft layered shadow; flat cards sit on the grouped background. */
  elevation?: 'flat' | 'lifted';
  children?: ReactNode;
}

export function Card({ padded = true, elevation = 'flat', className, children, ...rest }: CardProps) {
  return (
    <div
      className={cn('rounded-card bg-surface', padded && 'p-4 lg:p-5', elevation === 'lifted' && 'shadow-card', className)}
      {...rest}
    >
      {children}
    </div>
  );
}

/** Section heading used above cards and grouped lists (sentence case, not caps). */
export function SectionHeader({ title, action, className }: { title: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('mb-2 mt-7 flex items-end justify-between px-1 first:mt-0', className)}>
      <h2 className="text-title text-label">{title}</h2>
      {action}
    </div>
  );
}
