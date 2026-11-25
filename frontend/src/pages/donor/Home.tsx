import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { BellOff, CalendarClock, ChevronRight } from 'lucide-react';
import { useAlerts } from '@/api/matching';
import { useEligibility } from '@/api/donations';
import { useDonorAppointments } from '@/api/appointments';
import { useSite } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Alert, Appointment } from '@/api/types';
import { formatDayLong, formatTime, parseLocal } from '@/lib/format';
import { EmptyState, ErrorState, LargeTitle, Page, SectionHeader, Skeleton, SkeletonList, listVariants } from '@/ui';
import { EligibilityCard } from './EligibilityCard';
import { AlertRow } from './AlertRow';
import { useDonor } from './useDonor';

const greeting = (h = new Date().getHours()) => (h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');

export function AlertList({ alerts, limit }: { alerts: Alert[]; limit?: number }) {
  const shown = limit ? alerts.slice(0, limit) : alerts;
  return (
    <motion.ul
      role="list"
      aria-label="Alerts"
      variants={listVariants}
      initial="initial"
      animate="animate"
      className="overflow-hidden rounded-card bg-surface [&>li:last-child_.row-sep]:hidden"
    >
      {shown.map((a) => (
        <AlertRow key={a.id} alert={a} />
      ))}
    </motion.ul>
  );
}

function UpNext({ appointment }: { appointment: Appointment }) {
  const site = useSite(appointment.siteId);
  const start = parseLocal(appointment.slotStart);
  return (
    <Link
      to="/donor/appointments"
      className="group flex h-full items-center gap-4 rounded-[22px] bg-surface p-5 transition-colors hover:bg-[var(--surface-2)]"
    >
      <div className="flex h-[60px] w-[56px] shrink-0 flex-col items-center overflow-hidden rounded-[12px] bg-surface-2 shadow-card" aria-hidden>
        <span className="w-full bg-[var(--red-fill)] py-0.5 text-center text-[10px] font-bold leading-4 text-white">{format(start, 'MMM')}</span>
        <span className="tabular flex flex-1 items-center text-[24px] font-semibold leading-none text-label">{format(start, 'd')}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-footnote font-medium text-label-2">Up next</p>
        <p className="truncate text-headline text-label">{site.data?.siteName ?? 'Donation appointment'}</p>
        <p className="text-callout text-label-2">
          {formatDayLong(appointment.slotStart)}, {formatTime(appointment.slotStart)}
        </p>
      </div>
      <ChevronRight size={18} className="shrink-0 text-label-3 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function NoUpcoming() {
  return (
    <div className="flex h-full items-center gap-4 rounded-[22px] bg-surface p-5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-fill text-label-2" aria-hidden>
        <CalendarClock size={22} />
      </span>
      <div>
        <p className="text-headline text-label">No appointment booked</p>
        <p className="text-callout text-label-2">Open an alert to book a slot at that hospital.</p>
      </div>
    </div>
  );
}

export function DonorHome() {
  const me = useDonor();
  const eligibility = useEligibility(me.id);
  const alerts = useAlerts(me.id);
  const appointments = useDonorAppointments(me.id);

  const unread = alerts.data?.filter((a) => !a.read).length ?? 0;
  const next = appointments.data
    ?.filter((a) => a.status === 'BOOKED' && parseLocal(a.slotEnd) > new Date())
    .sort((a, b) => a.slotStart.localeCompare(b.slotStart))[0];

  return (
    <Page title="Home">
      <LargeTitle title={`${greeting()}, ${me.firstName}`} subtitle={format(new Date(), 'EEEE d MMMM')} />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <EligibilityCard
          eligibility={eligibility.data}
          bloodGroup={me.bloodGroup}
          isLoading={eligibility.isLoading}
          error={eligibility.isError ? errorText(eligibility.error) : null}
          onRetry={() => eligibility.refetch()}
        />
        {appointments.isLoading ? (
          // Reserve the card's room so nothing shifts when the appointment arrives.
          <Skeleton className="h-[100px] w-full lg:h-full" rounded="rounded-[22px]" />
        ) : next ? (
          <UpNext appointment={next} />
        ) : (
          <NoUpcoming />
        )}
      </div>

      <SectionHeader
        title={
          <span className="inline-flex items-center gap-2">
            Alerts
            {unread > 0 && (
              <span className="tabular rounded-full bg-[var(--blue-fill)] px-2 text-[13px] font-semibold leading-[22px] text-white">{unread} new</span>
            )}
          </span>
        }
        action={
          (alerts.data?.length ?? 0) > 5 && (
            <Link to="/donor/alerts" className="text-body text-[var(--blue-ink)]">
              See all
            </Link>
          )
        }
        className="mt-9"
      />
      {alerts.isLoading ? (
        <SkeletonList rows={3} label="Loading alerts" />
      ) : alerts.isError ? (
        <ErrorState message={errorText(alerts.error)} onRetry={() => alerts.refetch()} />
      ) : alerts.data && alerts.data.length > 0 ? (
        <AlertList alerts={alerts.data} limit={5} />
      ) : (
        <EmptyState
          icon={<BellOff size={24} />}
          title="No alerts right now"
          message="When a hospital near you needs your blood type, the alert shows up here."
        />
      )}
    </Page>
  );
}

export function DonorAlerts() {
  const me = useDonor();
  const alerts = useAlerts(me.id);
  return (
    <Page title="Alerts">
      <LargeTitle title="Alerts" subtitle="Hospitals near you that need your blood type" />
      {alerts.isLoading ? (
        <SkeletonList rows={4} label="Loading alerts" />
      ) : alerts.isError ? (
        <ErrorState message={errorText(alerts.error)} onRetry={() => alerts.refetch()} />
      ) : alerts.data && alerts.data.length > 0 ? (
        <AlertList alerts={alerts.data} />
      ) : (
        <EmptyState icon={<BellOff size={24} />} title="No alerts right now" message="You’ll be alerted when a hospital near you needs your blood type." />
      )}
    </Page>
  );
}
