import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, ClipboardX, MapPin, Search, UsersRound } from 'lucide-react';
import { useBloodRequest, useSetRequestStatus, useVerifyRequest } from '@/api/requests';
import { useMatchResult, useRunMatching } from '@/api/matching';
import { useUsersByIds } from '@/api/users';
import { isNotFound } from '@/api/http';
import { errorText } from '@/api/queryClient';
import type { BloodRequest, MatchResult } from '@/api/types';
import { formatDate, formatKm, timeAgo } from '@/lib/format';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  MapView,
  Notice,
  Page,
  SectionHeader,
  Skeleton,
  StatusPill,
  UrgencyPill,
  itemVariants,
  listVariants,
  toast,
  type MapPin as Pin,
} from '@/ui';

function BackLink() {
  return (
    // Own landmark: a lone navigation link, not a link inside a run of text (axe link-in-text-block).
    <nav aria-label="Back" className="mb-3">
      <Link to="/hospital/needs" className="-ml-1.5 inline-flex h-9 items-center gap-0.5 rounded-full pr-3 text-body text-[var(--blue-ink)] hover:opacity-80">
        <ChevronLeft size={24} strokeWidth={2.2} aria-hidden />
        Needs
      </Link>
    </nav>
  );
}

function Summary({ need }: { need: BloodRequest }) {
  const facts: Array<[string, string]> = [
    ['Quantity', `${need.quantity} ${need.quantity === 1 ? 'unit' : 'units'}`],
    ['Needed by', need.neededBy ? formatDate(need.neededBy, 'd MMM, HH:mm') : 'As soon as possible'],
    ['Posted', timeAgo(need.createdAt)],
  ];
  return (
    <section className="rounded-[22px] bg-surface p-5 sm:p-6" aria-label="Need">
      <div className="flex items-start gap-4">
        <span
          className="tabular flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] text-[26px] font-bold tracking-tight"
          style={{ background: 'var(--red-tint)', color: 'var(--red-ink)' }}
          aria-label={`Blood group ${need.bloodGroup}`}
        >
          {need.bloodGroup.replace('-', '−')}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold leading-[32px] tracking-[-0.02em] text-label sm:text-[28px] sm:leading-[34px]">
            {need.quantity} {need.quantity === 1 ? 'unit' : 'units'} of {need.bloodGroup.replace('-', '−')}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <UrgencyPill urgency={need.urgency} />
            <StatusPill status={need.status} />
          </div>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3 rounded-card bg-surface-2 p-3.5">
        {facts.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-caption text-label-2">{k}</dt>
            <dd className="tabular mt-0.5 text-callout font-semibold leading-tight text-label">{v}</dd>
          </div>
        ))}
      </dl>
      {need.notes && <p className="mt-4 text-body text-label">{need.notes}</p>}
    </section>
  );
}

function RankedDonors({ result }: { result: MatchResult }) {
  return (
    <motion.ol
      aria-label="Ranked donors"
      variants={listVariants}
      initial="initial"
      animate="animate"
      className="overflow-hidden rounded-card bg-surface"
    >
      {result.donors.map((d, i) => (
        <motion.li key={d.donorId} variants={itemVariants} data-testid="ranked-donor" className="flex items-center gap-3 px-4 py-3 [&:not(:last-child)]:hairline-b">
          <span
            className="tabular flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-footnote font-bold"
            style={i === 0 ? { background: 'var(--blue-fill)', color: '#fff' } : { background: 'var(--fill)', color: 'var(--label-2)' }}
            aria-label={`Rank ${i + 1}`}
          >
            {i + 1}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium text-label">
              {d.firstName} {d.lastName}
            </p>
            <p className="truncate text-footnote text-label-2">{d.city ?? 'City unknown'}</p>
          </div>
          <Badge group={d.bloodGroup} size="sm" />
          <span className="tabular w-[64px] shrink-0 text-right text-body font-semibold text-label">{formatKm(d.distanceKm)}</span>
        </motion.li>
      ))}
    </motion.ol>
  );
}

function MatchSection({ need, result }: { need: BloodRequest; result: MatchResult }) {
  const donors = useUsersByIds(result.donors.map((d) => d.donorId));
  const pins: Pin[] = [];
  if (need.latitude != null && need.longitude != null) {
    pins.push({ id: 'site', lat: need.latitude, lng: need.longitude, label: need.siteName ?? 'Hospital', color: 'pink' });
  }
  result.donors.forEach((d, i) => {
    const u = donors.byId.get(d.donorId);
    if (u?.latitude != null && u.longitude != null) {
      pins.push({ id: `donor-${d.donorId}`, lat: u.latitude, lng: u.longitude, label: `${i + 1}. ${d.firstName} ${d.lastName}`, color: 'blue', kind: 'dot' });
    }
  });

  return (
    <>
      {result.warning && (
        <Notice tone="orange" title="No donor proposed" className="mb-4">
          {result.warning}
        </Notice>
      )}
      {result.donors.length === 0 ? (
        <EmptyState
          icon={<UsersRound size={24} />}
          title="No compatible donor available"
          message={
            result.warning
              ? 'Run the search again once the service is back.'
              : `No eligible ${result.compatibleGroups.map((g) => g.replace('-', '−')).join(', ')} donor was found. Try again later.`
          }
        />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="min-w-0 lg:order-2">
            <MapView pins={pins} height={340} fitPadding={40} />
            <p className="mt-2 flex items-center gap-4 px-1 text-footnote text-label-2">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--pink-fill)]" aria-hidden /> Your hospital
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--blue-fill)]" aria-hidden /> Donors, by rank
              </span>
            </p>
          </div>
          <div className="min-w-0 lg:order-1">
            <RankedDonors result={result} />
            <p className="mt-2 px-1 text-footnote text-label-2">
              Compatible groups {result.compatibleGroups.map((g) => g.replace('-', '−')).join(', ')}. Only donors who can give today are ranked, nearest first.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export function HospitalNeedDetail() {
  const { requestId = '' } = useParams();
  const need = useBloodRequest(requestId);
  const match = useMatchResult(requestId);
  const run = useRunMatching();
  const verify = useVerifyRequest();
  const setStatus = useSetRequestStatus();
  const [confirmFulfilled, setConfirmFulfilled] = useState(false);

  if (need.isLoading) {
    // Same frame as the loaded page (Page + back link + summary-sized blocks), so nothing jumps on arrival.
    return (
      <Page title="Need">
        <BackLink />
        <div role="status" aria-label="Loading need">
          <Skeleton className="h-[232px] w-full" rounded="rounded-[22px]" />
          <Skeleton className="mt-4 h-[52px] w-full sm:w-[180px]" rounded="rounded-[14px]" />
          <Skeleton className="mt-9 h-[280px] w-full" rounded="rounded-card" />
        </div>
      </Page>
    );
  }
  if (need.isError || !need.data) {
    return (
      <Page title="Need">
        <BackLink />
        {isNotFound(need.error) ? (
          <EmptyState icon={<ClipboardX size={24} />} title="This need doesn’t exist" message="It may have been removed. Go back to your needs." />
        ) : (
          <ErrorState message={errorText(need.error)} onRetry={() => need.refetch()} />
        )}
      </Page>
    );
  }

  const n = need.data;
  const open = n.status === 'OPEN';
  const findDonors = () =>
    run.mutate(
      { requestId: n.id },
      {
        onSuccess: (r) => {
          if (r.warning) toast.info('Matching ran, but no donor could be proposed.');
          else if (r.alertsSent > 0) toast.success(`${r.alertsSent} ${r.alertsSent === 1 ? 'alert' : 'alerts'} sent`);
          else if (r.donors.length > 0) toast.success('Ranking updated. These donors were already alerted.');
          else toast.info('No compatible donor available right now.');
        },
      },
    );

  const result = match.data;

  return (
    <Page title={`${n.bloodGroup} need`}>
      <BackLink />
      <Summary need={n} />

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        {open && (
          <Button tone="accent" size="lg" icon={<Search size={18} strokeWidth={2.4} />} loading={run.isPending} onClick={findDonors}>
            {result ? 'Find donors again' : 'Find donors'}
          </Button>
        )}
        {n.status === 'TO_VERIFY' && (
          <Button
            size="lg"
            loading={verify.isPending}
            onClick={() =>
              verify.mutate(n.id, {
                onSuccess: (v) => (v.status === 'OPEN' ? toast.success('Need verified. You can find donors now.') : toast.info('Still to verify. Try again in a moment.')),
              })
            }
          >
            Verify need
          </Button>
        )}
        {open && (
          <Button variant="gray" size="lg" onClick={() => setConfirmFulfilled(true)}>
            Mark fulfilled
          </Button>
        )}
      </div>
      {n.status === 'TO_VERIFY' && (
        <Notice tone="orange" title="Waiting for the site check" className="mt-4">
          The need was saved while the user service was unavailable, so it has no position yet. Verify it to open it to donors.
        </Notice>
      )}

      <SectionHeader
        className="mt-9"
        title="Donors"
        action={
          result && (
            <span className="text-footnote text-label-2">
              Matched {timeAgo(result.matchedAt).replace(/^(Just now|Yesterday)$/, (s) => s.toLowerCase())}
              {result.alertsSent > 0 && `, ${result.alertsSent} ${result.alertsSent === 1 ? 'alert' : 'alerts'} sent`}
            </span>
          )
        }
      />
      {match.isLoading ? (
        <Skeleton className="h-[280px] w-full" rounded="rounded-card" />
      ) : result ? (
        <MatchSection need={n} result={result} />
      ) : !match.isError ? (
        <EmptyState
          icon={<MapPin size={24} />}
          title="No donors matched yet"
          message={
            open
              ? 'Find donors ranks compatible, eligible donors by distance, and each one gets an alert.'
              : 'Donors can be matched only while the need is open.'
          }
        />
      ) : (
        <ErrorState message={errorText(match.error)} onRetry={() => match.refetch()} />
      )}

      <ConfirmDialog
        open={confirmFulfilled}
        title="Mark this need fulfilled?"
        message="Donors stop seeing it and can’t book for it any more."
        confirmLabel="Mark fulfilled"
        cancelLabel="Keep open"
        loading={setStatus.isPending}
        onCancel={() => setConfirmFulfilled(false)}
        onConfirm={() =>
          setStatus.mutate(
            { id: n.id, status: 'FULFILLED' },
            {
              onSuccess: () => {
                toast.success('Need marked fulfilled');
                setConfirmFulfilled(false);
              },
              onError: () => setConfirmFulfilled(false),
            },
          )
        }
      />
    </Page>
  );
}
