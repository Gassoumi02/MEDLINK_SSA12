import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { addDays } from 'date-fns';
import { CalendarX2 } from 'lucide-react';
import { useNoShowAppointment, useSiteAppointments } from '@/api/appointments';
import { useUsersByIds } from '@/api/users';
import { errorText } from '@/api/queryClient';
import type { Appointment, User } from '@/api/types';
import { dayPhrase, formatDayLong, formatTime, nextDays, toLocalDate } from '@/lib/format';
import {
  Badge,
  Button,
  ConfirmDialog,
  DateStrip,
  EmptyState,
  ErrorState,
  LargeTitle,
  Page,
  SkeletonList,
  StatusPill,
  itemVariants,
  listVariants,
  toast,
} from '@/ui';
import { useSiteMe } from '../shared/useSiteMe';
import { CompleteSheet } from './CompleteSheet';

const donorName = (u: User | undefined, id: number) => (u ? `${u.firstName} ${u.lastName}` : `Donor ${id}`);

export function AppointmentRow({
  a,
  donor,
  onComplete,
  onNoShow,
}: {
  a: Appointment;
  donor: User | undefined;
  onComplete?: (a: Appointment) => void;
  onNoShow?: (a: Appointment) => void;
}) {
  const booked = a.status === 'BOOKED';
  const actions = booked && (onComplete || onNoShow);
  return (
    <motion.li variants={itemVariants} data-testid="site-appointment" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 [&:not(:last-child)]:hairline-b">
      <div className="w-[52px] shrink-0">
        <p className="tabular text-headline text-label">{formatTime(a.slotStart)}</p>
        <p className="tabular text-caption text-label-2">{formatTime(a.slotEnd)}</p>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-body font-medium text-label">{donorName(donor, a.donorId)}</p>
          <p className="truncate text-footnote text-label-2">{donor?.phone ?? donor?.city ?? 'Donor'}</p>
        </div>
        {donor?.bloodGroup && <Badge group={donor.bloodGroup} size="sm" />}
        {(!booked || !actions) && <StatusPill status={a.status} />}
      </div>
      {actions && (
        <div className="flex w-full justify-end gap-2 sm:w-auto">
          {onNoShow && (
            <Button size="sm" variant="gray" onClick={() => onNoShow(a)}>
              No-show
            </Button>
          )}
          {onComplete && (
            <Button size="sm" tone="green" onClick={() => onComplete(a)}>
              Complete
            </Button>
          )}
        </div>
      )}
    </motion.li>
  );
}

export function HospitalAppointments() {
  const me = useSiteMe();
  const days = useMemo(() => nextDays(8, addDays(new Date(), -1)), []);
  const [day, setDay] = useState(() => toLocalDate(new Date()));
  const q = useSiteAppointments(me.id, day);
  const list = useMemo(() => [...(q.data ?? [])].sort((a, b) => a.slotStart.localeCompare(b.slotStart)), [q.data]);
  const donors = useUsersByIds(list.map((a) => a.donorId));
  const noShow = useNoShowAppointment();
  const [completing, setCompleting] = useState<Appointment | null>(null);
  const [missing, setMissing] = useState<Appointment | null>(null);

  const booked = list.filter((a) => a.status === 'BOOKED').length;
  const done = list.filter((a) => a.status === 'COMPLETED').length;

  const confirmNoShow = () => {
    if (!missing) return;
    noShow.mutate(missing.id, {
      onSuccess: () => {
        toast.success('Marked as no-show');
        setMissing(null);
      },
      onError: () => setMissing(null),
    });
  };

  return (
    <Page title="Appointments">
      <LargeTitle title="Appointments" subtitle={me.siteName ?? undefined} />

      <div className="rounded-card bg-surface px-2 py-1.5 sm:px-3">
        <DateStrip days={days} value={day} onChange={setDay} label="Choose a day" />
      </div>

      <div className="mb-2 mt-7 flex items-end justify-between px-1">
        <h2 className="text-title text-label">{formatDayLong(day)}</h2>
        {list.length > 0 && (
          <p className="tabular text-footnote text-label-2">
            {booked} to come, {done} completed
          </p>
        )}
      </div>

      {q.isLoading ? (
        <SkeletonList rows={3} label="Loading appointments" />
      ) : q.isError ? (
        <ErrorState message={errorText(q.error)} onRetry={() => q.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon={<CalendarX2 size={24} />} title={`No appointment ${dayPhrase(day)}`} message="Donors who book a slot for one of your needs appear here." />
      ) : (
        <motion.ul key={day} role="list" aria-label="Appointments" variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
          {list.map((a) => (
            <AppointmentRow key={a.id} a={a} donor={donors.byId.get(a.donorId)} onComplete={setCompleting} onNoShow={setMissing} />
          ))}
        </motion.ul>
      )}

      <CompleteSheet appointment={completing} donor={completing ? donors.byId.get(completing.donorId) : undefined} onClose={() => setCompleting(null)} />
      <ConfirmDialog
        open={!!missing}
        title="Mark as no-show?"
        message={missing ? `${donorName(donors.byId.get(missing.donorId), missing.donorId)} didn’t come at ${formatTime(missing.slotStart)}. The slot is freed.` : undefined}
        confirmLabel="Mark no-show"
        cancelLabel="Back"
        destructive
        loading={noShow.isPending}
        onConfirm={confirmNoShow}
        onCancel={() => setMissing(null)}
      />
    </Page>
  );
}
