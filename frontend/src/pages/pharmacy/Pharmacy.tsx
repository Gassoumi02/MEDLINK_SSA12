import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ClipboardList, HandHeart, PackageOpen, Pill as PillIcon, Store } from 'lucide-react';
import { useSiteStock, useSurplus } from '@/api/stocks';
import { useUrgentRequests } from '@/api/requests';
import { errorText } from '@/api/queryClient';
import type { StockItem, StockType } from '@/api/types';
import { formatDate } from '@/lib/format';
import {
  Badge,
  EmptyState,
  ErrorState,
  LargeTitle,
  Page,
  Pill,
  SectionHeader,
  SegmentedControl,
  SkeletonList,
  itemVariants,
  listVariants,
} from '@/ui';
import { NeedList, NeedRow } from '../shared/NeedRow';
import { StockView } from '../shared/StockView';
import { SurplusForm } from '../shared/SurplusForm';
import { useSiteMe } from '../shared/useSiteMe';

/** One surplus item: blood badge or medicine glyph, name, quantity and expiry. */
function SurplusRow({ item }: { item: StockItem }) {
  const name = item.type === 'BLOOD' ? `Blood ${item.bloodGroup?.replace('-', '−')}` : (item.medicineName ?? 'Medicine');
  return (
    <motion.li variants={itemVariants} data-testid="surplus-row" className="flex items-center gap-3 px-4 py-3 [&:not(:last-child)]:hairline-b">
      {item.type === 'BLOOD' && item.bloodGroup ? (
        <Badge group={item.bloodGroup} />
      ) : (
        <span className="flex h-7 w-[42px] shrink-0 items-center justify-center rounded-full" style={{ background: 'var(--indigo-tint)', color: 'var(--indigo)' }} aria-hidden>
          <PillIcon size={15} />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-body text-label">{name}</p>
        <p className="text-footnote text-label-2">{item.expiresAt ? `Expires ${formatDate(item.expiresAt, 'd MMM yyyy')}` : 'No expiry date'}</p>
      </div>
      <span className="tabular shrink-0 text-body font-semibold text-label">
        {item.quantity} <span className="font-normal text-label-2">{item.unit}</span>
      </span>
    </motion.li>
  );
}

function SurplusList({ items, label }: { items: StockItem[]; label: string }) {
  return (
    <motion.ul role="list" aria-label={label} variants={listVariants} initial="initial" animate="animate" className="overflow-hidden rounded-card bg-surface">
      {items.map((i) => (
        <SurplusRow key={i.id} item={i} />
      ))}
    </motion.ul>
  );
}

export function PharmacyStock() {
  const me = useSiteMe();
  return (
    <Page title="Stock">
      <LargeTitle
        title="Stock"
        subtitle={me.siteName ?? undefined}
        actions={
          <Link to="/pharmacy/surplus" aria-label="Declare surplus" className="inline-flex h-11 items-center gap-2 rounded-control px-5 text-[15px] font-semibold transition-[filter,transform] duration-150 hover:brightness-[1.06] active:scale-[0.97] active:brightness-95" style={{ background: 'var(--blue-tint)', color: 'var(--blue-ink)' }}>
            <HandHeart size={17} aria-hidden />
            <span className="hidden sm:inline">Declare surplus</span>
            <span className="sm:hidden">Surplus</span>
          </Link>
        }
      />
      <StockView siteId={me.id} bloodFirst={false} />
    </Page>
  );
}

export function PharmacySurplus() {
  const me = useSiteMe();
  const stock = useSiteStock(me.id);
  const mine = (stock.data?.items ?? []).filter((i) => i.surplus);
  return (
    <Page title="Declare surplus">
      <LargeTitle title="Declare surplus" subtitle="Offer what you won’t use, so another site can take it." />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-8 gap-y-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 rounded-[22px] bg-surface p-5 sm:p-6">
          <SurplusForm siteId={me.id} siteName={me.siteName} />
        </div>
        <section aria-label="Your surplus" className="mt-7 min-w-0 lg:mt-0">
          <SectionHeader title="Your surplus" action={<Link to="/pharmacy/market" className="text-body text-[var(--blue-ink)]">Market</Link>} />
          {stock.isLoading ? (
            <SkeletonList rows={2} label="Loading your surplus" />
          ) : stock.isError ? (
            <ErrorState message={errorText(stock.error)} onRetry={() => stock.refetch()} />
          ) : mine.length === 0 ? (
            <EmptyState icon={<PackageOpen size={24} />} title="Nothing declared yet" message="What you declare shows up here and in the surplus market." />
          ) : (
            <SurplusList items={mine} label="Your surplus" />
          )}
          <p className="mt-2 px-1 text-footnote text-label-2">Declaring again for the same item replaces its quantity.</p>
        </section>
      </div>
    </Page>
  );
}

type MarketFilter = 'ALL' | StockType;

/** Surplus market: read-only list for hospitals too (`declareTo` = where this role declares surplus). */
export function PharmacyMarket({ declareTo = '/pharmacy/surplus' }: { declareTo?: string }) {
  const me = useSiteMe();
  const [filter, setFilter] = useState<MarketFilter>('ALL');
  const surplus = useSurplus(filter === 'ALL' ? undefined : filter);
  const groups = useMemo(() => {
    const map = new Map<number, { siteId: number; siteName: string; items: StockItem[] }>();
    for (const i of surplus.data ?? []) {
      const g = map.get(i.siteId) ?? { siteId: i.siteId, siteName: i.siteName ?? `Site ${i.siteId}`, items: [] };
      g.items.push(i);
      map.set(i.siteId, g);
    }
    // Other sites first (that's what you came for), then yours.
    return [...map.values()].sort((a, b) => Number(a.siteId === me.id) - Number(b.siteId === me.id) || a.siteName.localeCompare(b.siteName));
  }, [surplus.data, me.id]);

  return (
    <Page title="Surplus market">
      <LargeTitle title="Surplus market" subtitle="Surplus declared by every site, ready to redistribute." />
      <SegmentedControl<MarketFilter>
        ariaLabel="Filter surplus by type"
        className="mb-5 w-full sm:w-[360px]"
        value={filter}
        onChange={setFilter}
        segments={[
          { value: 'ALL', label: 'All' },
          { value: 'MEDICINE', label: 'Medicines' },
          { value: 'BLOOD', label: 'Blood' },
        ]}
      />
      {surplus.isLoading ? (
        <SkeletonList rows={3} label="Loading surplus" />
      ) : surplus.isError ? (
        <ErrorState message={errorText(surplus.error)} onRetry={() => surplus.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={<Store size={24} />}
          title="No surplus on offer"
          message="When a site declares something it won’t use, it shows up here."
          action={
            <Link to={declareTo} className="text-body font-semibold text-[var(--blue-ink)]">
              Declare surplus
            </Link>
          }
        />
      ) : (
        <div className="space-y-7">
          {groups.map((g) => (
            <section key={g.siteId} aria-label={g.siteName} data-testid="market-site">
              <div className="mb-2 flex items-center gap-2 px-1">
                <h2 className="truncate text-headline text-label">{g.siteName}</h2>
                {g.siteId === me.id && <Pill tone="blue">Your site</Pill>}
                <span className="tabular ml-auto shrink-0 text-footnote text-label-2">
                  {g.items.length} {g.items.length === 1 ? 'item' : 'items'}
                </span>
              </div>
              <SurplusList items={g.items} label={`Surplus of ${g.siteName}`} />
            </section>
          ))}
        </div>
      )}
    </Page>
  );
}

export function PharmacyNeeds() {
  const needs = useUrgentRequests();
  return (
    <Page title="Needs">
      <LargeTitle title="Needs" subtitle="Open blood needs across the network, most urgent first." />
      {needs.isLoading ? (
        <SkeletonList rows={4} label="Loading needs" />
      ) : needs.isError ? (
        <ErrorState message={errorText(needs.error)} onRetry={() => needs.refetch()} />
      ) : (needs.data ?? []).length === 0 ? (
        <EmptyState icon={<ClipboardList size={24} />} title="No open need" message="Hospitals haven’t published any blood need right now." />
      ) : (
        <NeedList label="Urgent needs">
          {needs.data!.map((n) => (
            <NeedRow key={n.id} need={n} showSite />
          ))}
        </NeedList>
      )}
    </Page>
  );
}

