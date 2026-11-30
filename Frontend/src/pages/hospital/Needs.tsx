import { useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import { useSiteRequests, useVerifyRequest } from '@/api/requests';
import { errorText } from '@/api/queryClient';
import type { BloodRequest } from '@/api/types';
import { Button, EmptyState, ErrorState, LargeTitle, Page, SegmentedControl, SkeletonList, toast } from '@/ui';
import { NeedList, NeedRow } from '../shared/NeedRow';
import { useSiteMe } from '../shared/useSiteMe';
import { NewNeedSheet } from './NewNeedSheet';

type Filter = 'OPEN' | 'TO_VERIFY' | 'CLOSED' | 'ALL';

const matches = (n: BloodRequest, f: Filter) =>
  f === 'ALL' ? true : f === 'CLOSED' ? n.status === 'FULFILLED' || n.status === 'CANCELLED' : n.status === f;

const urgencyRank = { CRITICAL: 0, HIGH: 1, NORMAL: 2 } as const;

function VerifyButton({ need }: { need: BloodRequest }) {
  const verify = useVerifyRequest();
  return (
    <Button
      size="sm"
      variant="tinted"
      loading={verify.isPending}
      aria-label={`Verify the ${need.bloodGroup} need`}
      onClick={() =>
        verify.mutate(need.id, {
          onSuccess: (n) =>
            n.status === 'OPEN'
              ? toast.success('Need verified. You can find donors now.')
              : n.status === 'CANCELLED'
                ? toast.info('Site not found, so the need was cancelled.')
                : toast.info('Still to verify. Try again in a moment.'),
        })
      }
    >
      Verify
    </Button>
  );
}

export function HospitalNeeds() {
  const me = useSiteMe();
  const needs = useSiteRequests(me.id);
  const [filter, setFilter] = useState<Filter>('OPEN');
  const [sheet, setSheet] = useState(false);

  const all = needs.data ?? [];
  const count = (f: Filter) => all.filter((n) => matches(n, f)).length;
  const list = all
    .filter((n) => matches(n, filter))
    .sort((a, b) => (filter === 'OPEN' ? urgencyRank[a.urgency] - urgencyRank[b.urgency] : 0) || b.createdAt.localeCompare(a.createdAt));
  const toVerify = count('TO_VERIFY');

  const label = (text: string, f: Filter) => {
    const n = count(f);
    return n > 0 && f !== 'ALL' ? `${text} (${n})` : text;
  };

  return (
    <Page title="Needs">
      <LargeTitle
        title="Needs"
        subtitle={me.siteName ?? undefined}
        actions={
          <Button tone="accent" icon={<Plus size={17} strokeWidth={2.5} />} onClick={() => setSheet(true)}>
            New need
          </Button>
        }
      />

      <div className="no-scrollbar -mx-4 mb-5 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <SegmentedControl<Filter>
          ariaLabel="Filter needs by status"
          className="min-w-full sm:min-w-[440px]"
          value={filter}
          onChange={setFilter}
          segments={[
            { value: 'OPEN', label: label('Open', 'OPEN') },
            { value: 'TO_VERIFY', label: label('To verify', 'TO_VERIFY') },
            { value: 'CLOSED', label: 'Closed' },
            { value: 'ALL', label: 'All' },
          ]}
        />
      </div>

      {needs.isLoading ? (
        <SkeletonList rows={4} label="Loading needs" />
      ) : needs.isError ? (
        <ErrorState message={errorText(needs.error)} onRetry={() => needs.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon={<ClipboardList size={24} />}
          title={filter === 'OPEN' ? 'No open need' : filter === 'TO_VERIFY' ? 'Nothing to verify' : filter === 'CLOSED' ? 'No closed need yet' : 'No needs yet'}
          message={
            filter === 'TO_VERIFY'
              ? 'Needs saved while the site check was unavailable appear here.'
              : 'Publish a need to alert compatible donors nearby.'
          }
          action={
            filter !== 'TO_VERIFY' && filter !== 'CLOSED' ? (
              <Button tone="accent" variant="tinted" icon={<Plus size={16} />} onClick={() => setSheet(true)}>
                New need
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {filter !== 'TO_VERIFY' && toVerify > 0 && (
            <button
              type="button"
              onClick={() => setFilter('TO_VERIFY')}
              className="mb-3 w-full rounded-control px-4 py-2.5 text-left text-footnote text-label transition-[filter] hover:brightness-95"
              style={{ background: 'var(--orange-tint)' }}
            >
              <span className="font-semibold" style={{ color: 'var(--orange-ink)' }}>
                {toVerify} {toVerify === 1 ? 'need waits' : 'needs wait'} for verification.
              </span>{' '}
              Verify them before finding donors.
            </button>
          )}
          <NeedList key={filter} label="Needs">
            {list.map((n) => (
              <NeedRow
                key={n.id}
                need={n}
                to={`/hospital/needs/${encodeURIComponent(n.id)}`}
                action={n.status === 'TO_VERIFY' ? <VerifyButton need={n} /> : undefined}
              />
            ))}
          </NeedList>
        </>
      )}

      <NewNeedSheet open={sheet} onClose={() => setSheet(false)} siteId={me.id} />
    </Page>
  );
}
