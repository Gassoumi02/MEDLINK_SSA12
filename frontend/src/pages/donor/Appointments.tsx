import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { CalendarX2, History } from 'lucide-react';
import { useCancelAppointment, useDonorAppointments } from '@/api/appointments';
import { useSite } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Appointment } from '@/api/types';
import { formatDayLong, formatTime, parseLocal } from '@/lib/format';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LargeTitle,
  Page,
  SegmentedControl,
  SkeletonList,
  StatusPill,
  itemVariants,
  listVariants,
  toast,
} from '@/ui';
import { useDonor } from './useDonor';

type Tab = 'upcoming' | 'past';

export const isUpcoming = (a: Appointment, now = new Date()) => a.status === 'BOOKED' && parseLocal(a.slotEnd) > now;

function CalendarTile({ slotStart, muted }: { slotStart: string; muted?: boolean }) {
  const d = parseLocal(slotStart);
  return (
    <div className="flex h-[56px] w-[52px] shrink-0 flex-col items-center overflow-hidden rounded-[12px] bg-surface-2 shadow-card" aria-hidden>
      <span
        className="w-full py-0.5 text-center text-[10px] font-bold leading-4 text-white"
        style={{ background: muted ? 'var(--label-3)' : 'var(--red-fill)' }}
      >
        {format(d, 'MMM')}
      </span>
      <span className="tabular flex flex-1 items-center text-[22px] font-semibold leading-none text-label">{format(d, 'd')}</span>
    </div>
  );
}

function AppointmentRow({ a, onCancel }: { a: Appointment; onCancel?: (a: Appointment) => void }) {
  const site = useSite(a.siteId);
  const upcoming = isUpcoming(a);
  return (
    <motion.li variants={itemVariants} className="flex items-center gap-4 px-4 py-3.5 [&:not(:last-child)]:hairline-b" data-testid="appointment-row">
      <CalendarTile slotStart={a.slotStart} muted={!upcoming} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-headline text-label">{site.data?.siteName ?? `Site ${a.siteId}`}</p>
        <p className="text-callout text-label-2">
          {formatDayLong(a.slotStart)}, <span className="tabular">{formatTime(a.slotStart)} – {formatTime(a.slotEnd)}</span>
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <StatusPill status={a.status} />
        {onCancel && upcoming && (
          <Button variant="plain" tone="red" size="sm" onClick={() => onCancel(a)}>
            Cancel
          </Button>
        )}
      </div>
    </motion.li>
  );
}

export function DonorAppointments() {
  const me = useDonor();
  const q = useDonorAppointments(me.id);
  const cancel = useCancelAppointment();
  const [tab, setTab] = useState<Tab>('upcoming');
  const [pending, setPending] = useState<Appointment | null>(null);

  const all = q.data ?? [];
  const upcoming = all.filter((a) => isUpcoming(a)).sort((a, b) => a.slotStart.localeCompare(b.slotStart));
  const past = all.filter((a) => !isUpcoming(a)).sort((a, b) => b.slotStart.localeCompare(a.slotStart));
  const list = tab === 'upcoming' ? upcoming : past;

  const confirmCancel = () => {
    if (!pending) return;
    cancel.mutate(pending.id, {
      onSuccess: () => {
        toast.success('Appointment cancelled');
        setPending(null);
      },
      onError: () => setPending(null),
    });
  };

  return (
    <Page title="Appointments">
      <LargeTitle title="Appointments" />
      <SegmentedControl<Tab>
        ariaLabel="Show appointments"
        className="mb-5 w-full sm:w-[320px]"
        value={tab}
        onChange={setTab}
        segments={[
          { value: 'upcoming', label: `Upcoming${upcoming.length ? ` (${upcoming.length})` : ''}` },
          { value: 'past', label: 'Past' },
        ]}
      />

      {q.isLoading ? (
        <SkeletonList rows={3} label="Loading appointments" />
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        tab === 'upcoming' ? (
          <EmptyState
            icon={<CalendarX2 size={24} />}
            title="No upcoming appointment"
            message="Book a slot from an alert and it will show up here."
            action={
              <Link to="/donor/alerts" className="text-body font-semibold text-[var(--blue-ink)]">
                See alerts
              </Link>
            }
          />
        ) : (
          <EmptyState icon={<History size={24} />} title="No past appointments" message="Your completed and cancelled appointments will appear here." />
        )
      ) : (
        <motion.ul key={tab} role="list" variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
          {list.map((a) => (
            <AppointmentRow key={a.id} a={a} onCancel={setPending} />
          ))}
        </motion.ul>
      )}

      <ConfirmDialog
        open={!!pending}
        title="Cancel this appointment?"
        message={pending ? `${formatDayLong(pending.slotStart)} at ${formatTime(pending.slotStart)}. The slot goes back to other donors.` : undefined}
        confirmLabel="Cancel appointment"
        cancelLabel="Keep"
        destructive
        loading={cancel.isPending}
        onConfirm={confirmCancel}
        onCancel={() => setPending(null)}
      />
    </Page>
  );
}
