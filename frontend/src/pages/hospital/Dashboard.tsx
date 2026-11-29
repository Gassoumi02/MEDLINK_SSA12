import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { format, isSameMonth, parseISO } from 'date-fns';
import { CalendarCheck, CalendarDays, ClipboardList, Droplets, HeartHandshake, Plus } from 'lucide-react';
import { useSiteRequests } from '@/api/requests';
import { useSiteAppointments } from '@/api/appointments';
import { useSiteStock } from '@/api/stocks';
import { useSiteDonations } from '@/api/donations';
import { useUsersByIds } from '@/api/users';
import { errorText } from '@/api/queryClient';
import { toLocalDate } from '@/lib/format';
import { Button, EmptyState, ErrorState, LargeTitle, Page, SectionHeader, Skeleton, SkeletonList, StatTile, listVariants } from '@/ui';
import { NeedList, NeedRow } from '../shared/NeedRow';
import { bloodUnits, stockLevel } from '../shared/StockView';
import { useSiteMe } from '../shared/useSiteMe';
import { AppointmentRow } from './Appointments';
import { NewNeedSheet } from './NewNeedSheet';

const urgencyRank = { CRITICAL: 0, HIGH: 1, NORMAL: 2 } as const;

function SeeAll({ to, children = 'See all' }: { to: string; children?: string }) {
  return (
    <Link to={to} className="text-body text-[var(--blue-ink)] hover:opacity-80">
      {children}
    </Link>
  );
}

export function HospitalDashboard() {
  const me = useSiteMe();
  const today = useMemo(() => toLocalDate(new Date()), []);
  const needs = useSiteRequests(me.id);
  const appts = useSiteAppointments(me.id, today);
  const stock = useSiteStock(me.id);
  const donations = useSiteDonations(me.id);
  const [sheet, setSheet] = useState(false);

  const open = (needs.data ?? []).filter((n) => n.status === 'OPEN');
  const urgent = [...open].sort((a, b) => urgencyRank[a.urgency] - urgencyRank[b.urgency] || a.createdAt.localeCompare(b.createdAt));
  const todays = [...(appts.data ?? [])].sort((a, b) => a.slotStart.localeCompare(b.slotStart));
  const donors = useUsersByIds(todays.map((a) => a.donorId));
  const oNeg = bloodUnits(stock.data?.items, 'O-');
  const oNegLevel = stockLevel(oNeg);
  const thisMonth = (donations.data ?? []).filter((d) => isSameMonth(parseISO(d.donatedAt), new Date())).reduce((s, d) => s + d.quantity, 0);
  const toCome = todays.filter((a) => a.status === 'BOOKED').length;
  const critical = open.filter((n) => n.urgency === 'CRITICAL').length;

  const num = (loading: boolean, v: number) => (loading ? <Skeleton className="mt-1 h-9 w-12" /> : v);

  return (
    <Page title="Dashboard">
      <LargeTitle
        title="Today"
        subtitle={
          <>
            {/* Phones show the date only, so the subtitle stays on one line; the site name is in the header avatar. */}
            {me.siteName && <span className="hidden sm:inline">{me.siteName}, </span>}
            {format(new Date(), 'EEEE d MMMM')}
          </>
        }
        actions={
          <Button tone="accent" icon={<Plus size={17} strokeWidth={2.5} />} onClick={() => setSheet(true)}>
            <span className="hidden sm:inline">New need</span>
            <span className="sm:hidden">New</span>
          </Button>
        }
      />

      <motion.div variants={listVariants} initial="initial" animate="animate" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          tone="pink"
          icon={<ClipboardList size={15} />}
          label="Open needs"
          value={num(needs.isLoading, open.length)}
          unit={critical > 0 ? <span className="text-footnote font-semibold text-[var(--red-ink)]">{critical} critical</span> : undefined}
        />
        <StatTile tone="blue" icon={<CalendarDays size={15} />} label="Appointments" value={num(appts.isLoading, todays.length)} unit={todays.length > 0 ? <span className="text-footnote">{toCome} to come</span> : undefined} />
        <StatTile
          tone={oNegLevel === 'low' ? 'orange' : 'red'}
          icon={<Droplets size={15} />}
          label="O− units"
          value={num(stock.isLoading, oNeg)}
          unit={
            oNegLevel !== 'ok' && !stock.isLoading ? (
              <span className={`text-footnote font-semibold ${oNegLevel === 'out' ? 'text-[var(--red-ink)]' : 'text-[var(--orange-ink)]'}`}>{oNegLevel === 'out' ? 'Out' : 'Low'}</span>
            ) : (
              'units'
            )
          }
        />
        <StatTile tone="green" icon={<HeartHandshake size={15} />} label="This month" value={num(donations.isLoading, thisMonth)} unit={thisMonth === 1 ? 'unit given' : 'units given'} />
      </motion.div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section aria-label="Urgent needs" className="mt-9">
          <SectionHeader title="Urgent needs" action={open.length > 0 && <SeeAll to="/hospital/needs" />} />
          {needs.isLoading ? (
            <SkeletonList rows={3} label="Loading needs" />
          ) : needs.isError ? (
            <ErrorState message={errorText(needs.error)} onRetry={() => needs.refetch()} />
          ) : urgent.length === 0 ? (
            <EmptyState
              icon={<ClipboardList size={24} />}
              title="No open need"
              message="Publish a need and compatible donors nearby get an alert."
              action={
                <Button tone="accent" variant="tinted" size="sm" icon={<Plus size={14} />} onClick={() => setSheet(true)}>
                  New need
                </Button>
              }
            />
          ) : (
            <NeedList label="Urgent needs">
              {urgent.slice(0, 5).map((n) => (
                <NeedRow key={n.id} need={n} to={`/hospital/needs/${encodeURIComponent(n.id)}`} />
              ))}
            </NeedList>
          )}
        </section>

        <section aria-label="Today’s appointments" className="mt-9">
          <SectionHeader title="Appointments" action={todays.length > 0 && <SeeAll to="/hospital/appointments">Manage</SeeAll>} />
          {appts.isLoading ? (
            <SkeletonList rows={3} label="Loading appointments" />
          ) : appts.isError ? (
            <ErrorState message={errorText(appts.error)} onRetry={() => appts.refetch()} />
          ) : todays.length === 0 ? (
            <EmptyState icon={<CalendarCheck size={24} />} title="No appointment today" message="Donors who book a slot for one of your needs appear here." />
          ) : (
            <motion.ul role="list" aria-label="Today’s appointments" variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
              {todays.slice(0, 6).map((a) => (
                <AppointmentRow key={a.id} a={a} donor={donors.byId.get(a.donorId)} />
              ))}
            </motion.ul>
          )}
        </section>
      </div>

      <NewNeedSheet open={sheet} onClose={() => setSheet(false)} siteId={me.id} />
    </Page>
  );
}
