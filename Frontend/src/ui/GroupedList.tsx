import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from './cn';
import { itemVariants, listVariants } from './motion';

/** iOS settings-style inset grouped list. Rows are separated by hairlines inset past the icon. */
export function GroupedList({
  header,
  action,
  footer,
  children,
  className,
  animate = false,
}: {
  header?: ReactNode;
  /** A small button at the right of the header (e.g. "Edit"). */
  action?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Staggers rows in (30 ms) on first render. */
  animate?: boolean;
}) {
  return (
    <section className={cn('mb-7', className)}>
      {/* h2: a grouped list sits directly under the page's h1 (no skipped heading level). */}
      {(header || action) && (
        <div className="mb-1.5 flex min-h-[22px] items-end justify-between gap-3 px-4">
          {header && <h2 className="text-footnote font-medium text-label-2">{header}</h2>}
          {action}
        </div>
      )}
      {/* Always drive the rows to "animate": without it they inherit the label of whatever motion parent
          is mounted above (e.g. Page) and can stay stuck at their hidden "initial" values. Only `animate`
          lists stagger in; the others start fully visible. */}
      <motion.ul
        role="list"
        variants={animate ? listVariants : undefined}
        initial={animate ? 'initial' : false}
        animate="animate"
        className="overflow-hidden rounded-card bg-surface [&>li:last-child_.row-sep]:hidden"
      >
        {children}
      </motion.ul>
      {footer && <p className="mt-1.5 px-4 text-footnote text-label-2">{footer}</p>}
    </section>
  );
}

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Icon tile on the left (pass `iconBg` for the coloured square). */
  icon?: ReactNode;
  iconBg?: string;
  leading?: ReactNode;
  /** Value or accessory on the right. */
  detail?: ReactNode;
  to?: string;
  onClick?: () => void;
  chevron?: boolean;
  destructive?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function ListRow({
  title,
  subtitle,
  icon,
  iconBg,
  leading,
  detail,
  to,
  onClick,
  chevron,
  destructive,
  className,
  ariaLabel,
}: ListRowProps) {
  const interactive = !!to || !!onClick;
  const showChevron = chevron ?? interactive;
  const inner = (
    <>
      {leading}
      {icon && (
        <span
          className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-white"
          style={{ background: iconBg ?? 'var(--blue)' }}
          aria-hidden
        >
          {icon}
        </span>
      )}
      <span className="relative flex min-h-[44px] min-w-0 flex-1 items-center gap-3 py-2.5 pr-4">
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-body', destructive ? 'text-[var(--red-ink)]' : 'text-label')}>{title}</span>
          {subtitle && <span className="mt-0.5 block truncate text-footnote text-label-2">{subtitle}</span>}
        </span>
        {detail && <span className="flex shrink-0 items-center gap-2 text-body text-label-2">{detail}</span>}
        {showChevron && <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-label-3" aria-hidden />}
        <span className="row-sep pointer-events-none absolute bottom-0 left-0 right-0 h-px bg-separator [transform:scaleY(0.5)]" />
      </span>
    </>
  );
  const base = cn(
    'flex w-full items-center gap-3 pl-4 text-left transition-colors duration-150',
    interactive && 'hover:bg-[var(--fill)] active:bg-[var(--fill-strong)] focus-visible:bg-[var(--fill)]',
    className,
  );
  return (
    <motion.li variants={itemVariants}>
      {to ? (
        <Link to={to} className={base} aria-label={ariaLabel}>
          {inner}
        </Link>
      ) : onClick ? (
        <button type="button" onClick={onClick} className={base} aria-label={ariaLabel}>
          {inner}
        </button>
      ) : (
        <div className={base}>{inner}</div>
      )}
    </motion.li>
  );
}
