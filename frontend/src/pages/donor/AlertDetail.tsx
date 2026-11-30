import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { BellOff, CalendarCheck, ChevronLeft, Clock, Droplets, Info, MapPin, Navigation } from 'lucide-react';
import { useAlerts, useMarkAlertRead } from '@/api/matching';
import { useBloodRequest } from '@/api/requests';
import { useBookAppointment, useSlots } from '@/api/appointments';
import { useEligibility } from '@/api/donations';
import { errorText } from '@/api/queryClient';
import type { Alert, BloodRequest, Slot } from '@/api/types';
import { format } from 'date-fns';
import { dayPhrase, toLocalDate, formatDate, formatDayLong, formatKm, formatTime, nextDays, timeAgo } from '@/lib/format';
import {
  Badge,
  Button,
  DateStrip,
  EmptyState,
  ErrorState,
  GroupedList,
  ListRow,
  MapView,
  Notice,
  Page,
  SectionHeader,
  Sheet,
  Skeleton,
  SlotGrid,
  SuccessCheck,
  UrgencyPill,
  toast,
  useIsWide,
  type MapPin as Pin,
} from '@/ui';
import { useDonor } from './useDonor';

function BackLink() {
  return (
    // Own landmark: a lone navigation link, not a link inside a run of text (axe link-in-text-block).
    <nav aria-label="Back" className="mb-3">
      <Link to="/donor" className="-ml-1.5 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 text-body text-[var(--blue-ink)] hover:opacity-80">
        <ChevronLeft size={24} strokeWidth={2.2} aria-hidden />
        Home
      </Link>
    </nav>
  );
}

function NeedDetails({ alert, need }: { alert: Alert; need: BloodRequest | undefined }) {
  return (
    <GroupedList>
      <ListRow icon={<Droplets size={17} />} iconBg="var(--pink)" title="Blood needed" detail={<Badge group={alert.bloodGroup} size="sm" />} />
      <ListRow
        icon={<span className="text-[13px] font-bold">#</span>}
        iconBg="var(--indigo)"
        title="Quantity"
        detail={need ? <span className="tabular">{need.quantity} {need.quantity === 1 ? 'unit' : 'units'}</span> : <Skeleton className="h-4 w-14" />}
      />
      <ListRow
        icon={<Clock size={17} />}
        iconBg="var(--orange)"
        title="Needed by"
        detail={need ? (need.neededBy ? formatDate(new Date(need.neededBy), 'd MMM, HH:mm') : 'As soon as possible') : <Skeleton className="h-4 w-20" />}
      />
      <ListRow icon={<Info size={17} />} iconBg="var(--label-3)" title="Posted" detail={timeAgo(alert.createdAt)} />
    </GroupedList>
  );
}

function BookingSheet({
  open,
  onClose,
  alert,
  slot,
  day,
  donorId,
}: {
  open: boolean;
  onClose: () => void;
  alert: Alert;
  slot: Slot | undefined;
  day: string;
  donorId: number;
}) {
  const book = useBookAppointment();
  const navigate = useNavigate();
  const [done, setDone] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (open) {
      setDone(false);
      book.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!slot) return null;
  const confirm = () =>
    book.mutate(
      { donorId, requestId: alert.requestId, siteId: alert.siteId, slotStart: slot.start },
      {
        onSuccess: () => {
          setDone(true);
          toast.success(`Booked for ${dayPhrase(day)} at ${formatTime(slot.start)}`);
          timer.current = setTimeout(() => navigate('/donor/appointments'), 1600);
        },
      },
    );

  return (
    <Sheet
      open={open}
      onClose={onClose}
      dismissible={!book.isPending && !done}
      title={done ? 'You’re booked' : 'Confirm your slot'}
      hideTitle={done}
      description={done ? undefined : 'The hospital team will expect you at this time.'}
      size="sm"
      footer={
        !done && (
          <Button size="lg" fullWidth tone="accent" loading={book.isPending} onClick={confirm} data-autofocus>
            Book this slot
          </Button>
        )
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {done ? (
          <motion.div key="done" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center py-6 text-center" data-testid="booking-success">
            <SuccessCheck />
            <p className="mt-5 text-title text-label">You’re booked</p>
            <p className="mt-1 text-headline text-label">{alert.siteName}</p>
            <p className="text-callout text-label-2">
              {formatDayLong(day)} at {formatTime(slot.start)}
            </p>
            <p className="mt-4 text-footnote text-label-2">Taking you to your appointments…</p>
          </motion.div>
        ) : (
          <motion.div key="confirm" exit={{ opacity: 0 }}>
            <div className="overflow-hidden rounded-card bg-surface-2">
              {[
                ['Hospital', alert.siteName ?? `Site ${alert.siteId}`],
                ['Day', formatDayLong(day)],
                ['Time', `${formatTime(slot.start)} – ${formatTime(slot.end)}`],
                ['Blood type', <Badge key="bg" group={alert.bloodGroup} size="sm" />],
              ].map(([k, v], i, arr) => (
                <div key={String(k)} className={`flex items-center justify-between gap-4 px-4 py-3 ${i < arr.length - 1 ? 'hairline-b' : ''}`}>
                  <span className="text-body text-label-2">{k}</span>
                  <span className="truncate text-right text-body font-medium text-label">{v}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 px-1 text-footnote text-label-2">Eat a light meal and drink water before you come. Bring an ID.</p>
          </motion.div>
        )}
      </AnimatePresence>
    </Sheet>
  );
}

export function AlertDetail() {
  const { alertId = '' } = useParams();
  const me = useDonor();
  const alerts = useAlerts(me.id);
  const alert = alerts.data?.find((a) => a.id === alertId);
  const need = useBloodRequest(alert?.requestId);
  const eligibility = useEligibility(me.id);
  const markRead = useMarkAlertRead();
  const wide = useIsWide();

  const days = useMemo(() => nextDays(7), []);
  const [day, setDay] = useState(days[0]!);
  const [slot, setSlot] = useState<Slot>();
  const [sheet, setSheet] = useState(false);
  const slots = useSlots(alert?.siteId, day);
  // Times already gone today are hidden rather than shown as full.
  const openSlots = useMemo(() => {
    const now = toLocalDate(new Date()) === day ? format(new Date(), "yyyy-MM-dd'T'HH:mm:ss") : '';
    return (slots.data ?? []).filter((s) => s.start > now);
  }, [slots.data, day]);

  // Mark the alert read once, when it is opened.
  const marked = useRef(false);
  useEffect(() => {
    if (alert && !alert.read && !marked.current) {
      marked.current = true;
      markRead.mutate({ donorId: me.id, alertId: alert.id });
    }
  }, [alert, me.id, markRead]);

  useEffect(() => setSlot(undefined), [day]);

  // Start on the first day that still has room: while the person hasn't picked a day themselves,
  // a day without a free slot moves the strip on to the next one (up to the last day shown).
  const autoDay = useRef(true);
  const hasRoom = openSlots.some((s) => s.remaining > 0);
  const lastDay = day === days[days.length - 1];
  const advancing = autoDay.current && !!slots.data && !hasRoom && !lastDay;
  useEffect(() => {
    if (!advancing) return;
    const i = days.indexOf(day);
    setDay(days[i + 1]!);
  }, [advancing, day, days]);
  const pickDay = (d: string) => {
    autoDay.current = false;
    setDay(d);
  };

  if (alerts.isLoading) {
    // Mirrors the loaded two-column layout (map, title, facts | booking card), inside the same Page frame.
    return (
      <Page title="Alert">
        <BackLink />
        <div role="status" aria-label="Loading alert" className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
          <div>
            <Skeleton className="h-[260px] w-full" rounded="rounded-card" />
            <Skeleton className="mt-5 h-8 w-2/3" />
            <Skeleton className="mt-2 h-5 w-1/3" />
            <Skeleton className="mt-6 h-[176px] w-full" rounded="rounded-card" />
          </div>
          <Skeleton className="h-[400px] w-full" rounded="rounded-card" />
        </div>
      </Page>
    );
  }
  if (alerts.isError) {
    return (
      <Page title="Alert">
        <BackLink />
        <ErrorState message={errorText(alerts.error)} onRetry={() => alerts.refetch()} />
      </Page>
    );
  }
  if (!alert) {
    return (
      <Page title="Alert">
        <BackLink />
        <EmptyState
          icon={<BellOff size={24} />}
          title="This alert isn’t available"
          message="The need may have been met already."
          action={
            <Link to="/donor" className="text-body font-semibold text-[var(--blue-ink)]">
              Back to home
            </Link>
          }
        />
      </Page>
    );
  }

  const site = need.data?.latitude != null && need.data?.longitude != null ? { lat: need.data.latitude, lng: need.data.longitude } : null;
  const pins: Pin[] = [
    ...(site ? [{ id: 'site', ...site, label: alert.siteName ?? 'Hospital', color: 'pink' as const }] : []),
    ...(me.latitude != null && me.longitude != null ? [{ id: 'me', lat: me.latitude, lng: me.longitude, label: 'You', color: 'blue' as const, kind: 'dot' as const }] : []),
  ];
  const closed = need.data && need.data.status !== 'OPEN';
  const notEligible = eligibility.data && !eligibility.data.eligible;
  const directions = site ? `https://www.openstreetmap.org/directions?to=${site.lat}%2C${site.lng}` : undefined;

  return (
    <Page title={alert.siteName ?? 'Alert'}>
      <BackLink />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-8">
        {/* Left: where and what */}
        <div className="min-w-0">
          <div className="relative">
            {pins.length > 0 ? (
              <MapView pins={pins} height={260} fitPadding={56} />
            ) : (
              <Skeleton className="h-[260px] w-full" rounded="rounded-card" />
            )}
          </div>

          <div className="mt-5">
            <h1 className="text-[26px] font-bold leading-[32px] tracking-[-0.02em] text-label sm:text-[28px] sm:leading-[34px]">{alert.siteName ?? 'Hospital'}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <p className="inline-flex items-center gap-1.5 text-body text-label-2">
                <MapPin size={15} aria-hidden />
                <span className="tabular">{formatKm(alert.distanceKm)}</span> from your home
              </p>
              <UrgencyPill urgency={alert.urgency} />
            </div>
          </div>
          {directions && (
            <a
              href={directions}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-body font-medium text-[var(--blue-ink)] hover:opacity-80"
            >
              <Navigation size={15} aria-hidden /> Directions
            </a>
          )}

          <div className="mt-6">
            <NeedDetails alert={alert} need={need.data} />
            {need.data?.notes && (
              <figure className="-mt-3 mb-7 rounded-card bg-surface p-4">
                <figcaption className="mb-1 text-footnote font-medium text-label-2">Note from the hospital</figcaption>
                <blockquote className="text-body text-label">{need.data.notes}</blockquote>
              </figure>
            )}
          </div>
        </div>

        {/* Right: booking */}
        <div className="min-w-0">
          <SectionHeader title="Book a slot" className="!mt-0" />
          {closed ? (
            <EmptyState icon={<CalendarCheck size={24} />} title="This need is closed" message="Thank you. The hospital no longer needs donors for it." />
          ) : (
            <div className="rounded-card bg-surface p-4 sm:p-5">
              {notEligible && (
                <Notice tone="orange" icon={<Info size={17} />} className="mb-4" title={eligibility.data?.nextEligibleDate ? `You can donate again from ${formatDate(eligibility.data.nextEligibleDate, 'd MMMM')}` : 'You can’t donate yet'}>
                  Your body is still recovering from your last donation, so booking is paused until then.
                </Notice>
              )}
              <DateStrip days={days} value={day} onChange={pickDay} />
              <div className="my-4 h-px bg-separator" />
              {slots.isLoading || advancing ? (
                <div role="status" aria-label="Loading slots" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {Array.from({ length: 8 }, (_, i) => (
                    <Skeleton key={i} className="h-[54px]" rounded="rounded-control" />
                  ))}
                </div>
              ) : slots.isError ? (
                <ErrorState message={errorText(slots.error)} onRetry={() => slots.refetch()} className="!bg-transparent !py-4" />
              ) : openSlots.some((s) => s.remaining > 0) ? (
                <fieldset disabled={!!notEligible} aria-label={notEligible ? 'Slots, unavailable until you can donate again' : 'Slots'} className={notEligible ? 'pointer-events-none opacity-45 grayscale' : undefined} data-testid="slot-fieldset">
                  <SlotGrid slots={openSlots} value={slot?.start} onChange={setSlot} />
                </fieldset>
              ) : notEligible ? null : (
                // Paused booking already explains itself in the notice above; this line is for eligible donors.
                <p className="py-6 text-center text-callout text-label-2">No free slot left this day. Try another day.</p>
              )}

              {(wide || notEligible) && (
                <div className="mt-5">
                  <Button
                    size="lg"
                    tone="accent"
                    variant={slot && !notEligible ? 'filled' : 'gray'}
                    fullWidth
                    disabled={!slot || !!notEligible}
                    onClick={() => setSheet(true)}
                  >
                    {notEligible ? 'Booking paused' : slot ? `Book ${formatTime(slot.start)}, ${dayPhrase(day)}` : 'Choose a time'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Phone: floating action above the tab bar */}
      {!closed && !wide && !notEligible && (
        <AnimatePresence>
          {slot && (
            <motion.div
              initial={{ y: 80, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 80, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
              className="fixed inset-x-4 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30"
            >
              <Button size="lg" tone="accent" fullWidth className="shadow-float" onClick={() => setSheet(true)}>
                Book {formatTime(slot.start)}, {dayPhrase(day)}
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <BookingSheet open={sheet} onClose={() => setSheet(false)} alert={alert} slot={slot} day={day} donorId={me.id} />
    </Page>
  );
}
