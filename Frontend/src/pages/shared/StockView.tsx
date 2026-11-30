import { motion } from 'framer-motion';
import { Pill as PillIcon } from 'lucide-react';
import { useSiteStock } from '@/api/stocks';
import { errorText } from '@/api/queryClient';
import { BLOOD_GROUPS, type BloodGroup, type StockItem } from '@/api/types';
import { formatDate } from '@/lib/format';
import { EmptyState, ErrorState, Pill, SectionHeader, Skeleton, cn, itemVariants, listVariants } from '@/ui';

/** Fewer units than this is low stock (orange). */
export const LOW_STOCK = 3;

export const bloodUnits = (items: StockItem[] | undefined, group: BloodGroup) =>
  items?.find((i) => i.type === 'BLOOD' && i.bloodGroup === group)?.quantity ?? 0;

/** 0 units = out (red), 1–2 = low (orange), otherwise fine. */
export const stockLevel = (qty: number): 'out' | 'low' | 'ok' => (qty <= 0 ? 'out' : qty < LOW_STOCK ? 'low' : 'ok');

function BloodTile({ group, item }: { group: BloodGroup; item: StockItem | undefined }) {
  const qty = item?.quantity ?? 0;
  const level = stockLevel(qty);
  const low = level !== 'ok';
  const tone = level === 'out' ? 'red' : 'orange';
  return (
    <motion.li
      variants={itemVariants}
      data-testid="blood-tile"
      data-low={low}
      data-level={level}
      aria-label={`${group}: ${qty} ${qty === 1 ? 'unit' : 'units'}${level === 'out' ? ', out of stock' : level === 'low' ? ', low stock' : ''}${item?.surplus ? ', surplus' : ''}`}
      className="relative flex flex-col rounded-card bg-surface p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="tabular text-[15px] font-bold tracking-tight text-label sm:text-[17px]">{group.replace('-', '−')}</span>
        {low ? (
          <span className="h-2 w-2 rounded-full sm:hidden" style={{ background: `var(--${tone})` }} aria-hidden />
        ) : null}
        {low ? (
          <span className="hidden sm:inline-flex">
            <Pill tone={tone}>{level === 'out' ? 'Out' : 'Low'}</Pill>
          </span>
        ) : item?.surplus ? (
          <span className="hidden sm:inline-flex">
            <Pill tone="green">Surplus</Pill>
          </span>
        ) : null}
      </div>
      <span
        className="tabular mt-3 text-[28px] font-bold leading-none tracking-tight sm:mt-5 sm:text-[34px]"
        style={{ color: low ? `var(--${tone}-ink)` : 'var(--label)' }}
      >
        {qty}
      </span>
      <span className="mt-1 text-caption text-label-2">{qty === 1 ? 'unit' : 'units'}</span>
    </motion.li>
  );
}

function MedicineTable({ items }: { items: StockItem[] }) {
  return (
    <div className="overflow-hidden rounded-card bg-surface">
      {/* Phone: rows */}
      <ul className="sm:hidden" aria-label="Medicines">
        {items.map((m) => (
          <li key={m.id} className="flex items-center gap-3 px-4 py-3 [&:not(:last-child)]:hairline-b">
            <div className="min-w-0 flex-1">
              <p className="truncate text-body text-label">{m.medicineName}</p>
              <p className="text-footnote text-label-2">{m.expiresAt ? `Expires ${formatDate(m.expiresAt, 'd MMM yyyy')}` : 'No expiry date'}</p>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              <span className="tabular text-body font-semibold text-label">
                {m.quantity} <span className="font-normal text-label-2">{m.unit}</span>
              </span>
              {m.surplus && <Pill tone="green">Surplus</Pill>}
            </div>
          </li>
        ))}
      </ul>
      {/* Wider: a real table */}
      <table className="hidden w-full text-left sm:table">
        <caption className="sr-only">Medicines</caption>
        <thead>
          <tr className="text-footnote text-label-2 hairline-b">
            <th scope="col" className="px-5 py-2.5 font-medium">Medicine</th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium">Quantity</th>
            <th scope="col" className="px-5 py-2.5 font-medium">Expires</th>
            <th scope="col" className="px-5 py-2.5 font-medium">
              <span className="sr-only">Status</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => (
            <tr key={m.id} className="text-body [&:not(:last-child)]:hairline-b">
              <td className="px-5 py-3 text-label">{m.medicineName}</td>
              <td className="tabular px-5 py-3 text-right font-semibold text-label">
                {m.quantity} <span className="font-normal text-label-2">{m.unit}</span>
              </td>
              <td className="tabular px-5 py-3 text-label-2">{m.expiresAt ? formatDate(m.expiresAt, 'd MMM yyyy') : '—'}</td>
              <td className="px-5 py-3 text-right">{m.surplus && <Pill tone="green">Surplus</Pill>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Blood (8 tiles: out in red, low in orange) and medicines of one site. Shared by hospital and pharmacy. */
export function StockView({ siteId, bloodFirst = true }: { siteId: number; bloodFirst?: boolean }) {
  const stock = useSiteStock(siteId);
  if (stock.isLoading) {
    return (
      <div role="status" aria-label="Loading stock">
        <div className="grid grid-cols-4 gap-2 sm:gap-3">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-[104px] sm:h-[132px]" rounded="rounded-card" />
          ))}
        </div>
        <Skeleton className="mt-8 h-40 w-full" rounded="rounded-card" />
      </div>
    );
  }
  if (stock.isError) return <ErrorState message={errorText(stock.error)} onRetry={() => stock.refetch()} />;

  const items = stock.data?.items ?? [];
  const medicines = items.filter((i) => i.type === 'MEDICINE').sort((a, b) => (a.medicineName ?? '').localeCompare(b.medicineName ?? ''));
  const totalUnits = items.filter((i) => i.type === 'BLOOD').reduce((s, i) => s + i.quantity, 0);
  // A site that holds no blood at all (a pharmacy) is not "low" on every group.
  const holdsBlood = items.some((i) => i.type === 'BLOOD');
  const outCount = BLOOD_GROUPS.filter((g) => stockLevel(bloodUnits(items, g)) === 'out').length;
  const lowCount = BLOOD_GROUPS.filter((g) => stockLevel(bloodUnits(items, g)) === 'low').length;

  // A site that holds no blood at all (a pharmacy) gets no wall of zero tiles, just a short line.
  const blood = !holdsBlood ? (
    <section aria-label="Blood" key="blood" className={cn(!bloodFirst && 'mt-9')}>
      <SectionHeader title="Blood" />
      <p className="rounded-card bg-surface px-4 py-3.5 text-callout text-label-2">
        This site holds no blood. Blood you declare as surplus shows up here.
      </p>
    </section>
  ) : (
    <section aria-label="Blood" key="blood" className={cn(!bloodFirst && 'mt-9')}>
      <SectionHeader
        title="Blood"
        action={
          <span className="text-footnote text-label-2">
            <span className="tabular">{totalUnits}</span> units
            {outCount > 0 && (
              <>
                , <span style={{ color: 'var(--red-ink)' }}>{outCount} out</span>
              </>
            )}
            {lowCount > 0 && (
              <>
                , <span style={{ color: 'var(--orange-ink)' }}>{lowCount} low</span>
              </>
            )}
          </span>
        }
      />
      <motion.ul role="list" variants={listVariants} initial="initial" animate="animate" className="grid grid-cols-4 gap-2 sm:gap-3">
        {BLOOD_GROUPS.map((g) => (
          <BloodTile key={g} group={g} item={items.find((i) => i.type === 'BLOOD' && i.bloodGroup === g)} />
        ))}
      </motion.ul>
      <p className="mt-2 px-1 text-footnote text-label-2">Red means none left, orange fewer than {LOW_STOCK} units.</p>
    </section>
  );
  const meds = (
    <section aria-label="Medicines" key="meds" className={cn(bloodFirst && 'mt-9')}>
      <SectionHeader title="Medicines" />
      {medicines.length > 0 ? (
        <MedicineTable items={medicines} />
      ) : (
        <EmptyState icon={<PillIcon size={24} />} title="No medicines in stock" message="Medicines you declare as surplus show up here." />
      )}
    </section>
  );
  return <div>{bloodFirst ? [blood, meds] : [meds, blood]}</div>;
}
