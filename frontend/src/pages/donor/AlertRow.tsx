import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronRight, MapPin } from 'lucide-react';
import type { Alert } from '@/api/types';
import { formatKm, timeAgo } from '@/lib/format';
import { Badge, UrgencyPill, itemVariants } from '@/ui';

/** One alert in a grouped list: unread dot, hospital, distance, time, blood group and urgency. */
export function AlertRow({ alert }: { alert: Alert }) {
  return (
    <motion.li variants={itemVariants} data-testid="alert-row">
      <Link
        to={`/donor/alerts/${encodeURIComponent(alert.id)}`}
        className="group flex items-center gap-3 pl-3 transition-colors hover:bg-[var(--fill)] active:bg-[var(--fill-strong)]"
        aria-label={`${alert.read ? '' : 'Unread. '}${alert.siteName ?? 'Hospital'} needs ${alert.bloodGroup}, ${alert.urgency.toLowerCase()} urgency, ${formatKm(alert.distanceKm)} away`}
      >
        <span className="flex w-2.5 justify-center" aria-hidden>
          {!alert.read && <span className="h-2.5 w-2.5 rounded-full bg-[var(--blue-fill)]" />}
        </span>
        <Badge group={alert.bloodGroup} />
        <span className="relative flex min-w-0 flex-1 items-center gap-3 py-3 pr-4">
          {/* Phone: the urgency pill drops beside the distance so the hospital name gets the full width. */}
          <span className="grid min-w-0 flex-1 grid-cols-[auto_1fr] items-center gap-x-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <span className={`col-span-2 block truncate sm:col-span-1 sm:col-start-1 text-body ${alert.read ? 'text-label' : 'font-semibold text-label'}`}>{alert.siteName ?? 'Hospital'}</span>
            <span className="mt-0.5 flex items-center gap-3 text-footnote text-label-2 sm:col-start-1 sm:row-start-2">
              <span className="inline-flex items-center gap-1">
                <MapPin size={12} aria-hidden />
                <span className="tabular">{formatKm(alert.distanceKm)}</span>
              </span>
              <span>{timeAgo(alert.createdAt)}</span>
            </span>
            <UrgencyPill urgency={alert.urgency} className="mt-0.5 justify-self-start sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:mt-0 sm:justify-self-end" />
          </span>
          <ChevronRight size={18} strokeWidth={2.4} className="shrink-0 text-label-3" aria-hidden />
          <span className="row-sep pointer-events-none absolute bottom-0 left-0 right-0 h-px bg-separator [transform:scaleY(0.5)]" />
        </span>
      </Link>
    </motion.li>
  );
}
