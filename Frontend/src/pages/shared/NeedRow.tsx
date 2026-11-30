import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight } from 'lucide-react';
import type { BloodRequest } from '@/api/types';
import { formatDate, timeAgo } from '@/lib/format';
import { Badge, StatusPill, UrgencyPill, cn, itemVariants, listVariants } from '@/ui';

const units = (n: number) => `${n} ${n === 1 ? 'unit' : 'units'}`;

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s);

/** When it's needed (or ASAP), then when it was posted: the line that tells two similar needs apart. */
export function needSubtitle(need: BloodRequest) {
  const due = need.neededBy ? `Needed by ${formatDate(need.neededBy, 'd MMM, HH:mm')}` : 'As soon as possible';
  return `${due}, posted ${lowerFirst(timeAgo(need.createdAt))}`;
}

/** One blood need: group badge, quantity (or site), when, urgency and status. */
export function NeedRow({ need, showSite, to, action }: { need: BloodRequest; showSite?: boolean; to?: string; action?: ReactNode }) {
  const title = showSite ? (need.siteName ?? `Site ${need.siteId}`) : `${units(need.quantity)} of ${need.bloodGroup.replace('-', '−')}`;
  const subtitle = showSite ? `${units(need.quantity)}, ${lowerFirst(needSubtitle(need))}` : needSubtitle(need);
  const body = (
    <>
      <Badge group={need.bloodGroup} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body font-medium text-label">{title}</span>
        <span className="mt-0.5 block truncate text-footnote text-label-2">{subtitle}</span>
        {need.notes && <span className="mt-0.5 block truncate text-footnote italic text-label-2">{need.notes}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2">
        {need.status !== 'OPEN' && <StatusPill status={need.status} />}
        {(need.status === 'OPEN' || need.status === 'TO_VERIFY') && <UrgencyPill urgency={need.urgency} />}
      </span>
    </>
  );
  return (
    <motion.li variants={itemVariants} data-testid="need-row" className="flex items-center [&:not(:last-child)]:hairline-b">
      {to ? (
        <Link
          to={to}
          className="flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-3 transition-colors hover:bg-[var(--fill)] active:bg-[var(--fill-strong)]"
        >
          {body}
          {!action && <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-label-3" aria-hidden />}
        </Link>
      ) : (
        <div className={cn('flex min-h-[64px] min-w-0 flex-1 items-center gap-3 py-3 pl-4', action ? 'pr-3' : 'pr-4')}>{body}</div>
      )}
      {action && <div className="shrink-0 pr-4">{action}</div>}
    </motion.li>
  );
}

export function NeedList({ children, label }: { children: ReactNode; label: string }) {
  return (
    <motion.ul role="list" aria-label={label} variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
      {children}
    </motion.ul>
  );
}
