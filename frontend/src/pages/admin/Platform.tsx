import { motion } from 'framer-motion';
import { format } from 'date-fns';
import {
  ArrowUpRight,
  BookOpenText,
  CalendarDays,
  ClipboardList,
  HeartHandshake,
  Network,
  Package,
  Radar,
  UsersRound,
  type LucideIcon,
} from 'lucide-react';
import { usePlatformHealth } from '@/api/platform';
import { errorText } from '@/api/queryClient';
import type { ServiceHealth } from '@/api/types';
import { ErrorState, LargeTitle, Page, SectionHeader, Skeleton, itemVariants, listVariants } from '@/ui';

const SWAGGER_URL = 'http://localhost:8080/swagger-ui.html';
const EUREKA_URL = 'http://localhost:8761';

const services: Record<string, { name: string; role: string; icon: LucideIcon; color: string }> = {
  'user-service': { name: 'Users', role: 'Profiles, sites and donor positions', icon: UsersRound, color: 'var(--blue)' },
  'request-service': { name: 'Requests', role: 'Blood needs published by hospitals', icon: ClipboardList, color: 'var(--pink)' },
  'appointment-service': { name: 'Appointments', role: 'Donation slots and bookings', icon: CalendarDays, color: 'var(--orange)' },
  'stock-service': { name: 'Stock', role: 'Blood units, medicines and surplus', icon: Package, color: 'var(--indigo)' },
  'donation-service': { name: 'Donations', role: 'Donation records and eligibility', icon: HeartHandshake, color: 'var(--red)' },
  'matching-service': { name: 'Matching', role: 'Ranks donors and sends alerts', icon: Radar, color: 'var(--green)' },
};
const ORDER = Object.keys(services);

function StatusDot({ up }: { up: boolean }) {
  const color = up ? 'var(--green)' : 'var(--red)';
  return (
    <span className="relative flex h-2.5 w-2.5" aria-hidden>
      {up && <span className="absolute inset-0 animate-ping rounded-full opacity-40 motion-reduce:hidden" style={{ background: color, animationDuration: '2.4s' }} />}
      <span className="relative h-2.5 w-2.5 rounded-full" style={{ background: color }} />
    </span>
  );
}

function ServiceCard({ s }: { s: ServiceHealth }) {
  const meta = services[s.service] ?? { name: s.service, role: 'MediLink service', icon: Network, color: 'var(--label-3)' };
  const up = s.status === 'UP';
  const Icon = meta.icon;
  return (
    <motion.li
      variants={itemVariants}
      data-testid="service-card"
      data-status={s.status}
      aria-label={`${meta.name}: ${up ? 'up' : 'down'}, ${s.instances} ${s.instances === 1 ? 'instance' : 'instances'}`}
      className="flex min-w-0 flex-col rounded-card bg-surface p-3.5 sm:p-4 lg:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className="flex h-8 w-8 items-center justify-center rounded-[9px] text-white sm:h-10 sm:w-10 sm:rounded-[11px]"
          style={{ background: meta.color }}
          aria-hidden
        >
          <Icon className="h-[17px] w-[17px] sm:h-5 sm:w-5" />
        </span>
        <span
          className="inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-caption font-semibold sm:h-[26px] sm:gap-2 sm:px-2.5 sm:text-footnote"
          style={{ background: up ? 'var(--green-tint)' : 'var(--red-tint)', color: up ? 'var(--green-ink)' : 'var(--red-ink)' }}
        >
          <StatusDot up={up} />
          {up ? 'Up' : 'Down'}
        </span>
      </div>
      <p className="mt-3 truncate text-headline text-label sm:mt-4">{meta.name}</p>
      <p className="mt-0.5 hidden text-footnote text-label-2 sm:block">{meta.role}</p>
      <p className="mt-0.5 text-footnote text-label-2 sm:hidden">
        <span className="tabular">{s.instances}</span> {s.instances === 1 ? 'instance' : 'instances'}
      </p>
      <p className="mt-4 hidden items-center justify-between pt-3 text-footnote text-label-2 hairline-t sm:flex">
        <span className="truncate">{s.service}</span>
        <span className="tabular shrink-0">
          {s.instances} {s.instances === 1 ? 'instance' : 'instances'}
        </span>
      </p>
    </motion.li>
  );
}

function ExternalCard({ href, title, detail, icon: Icon }: { href: string; title: string; detail: string; icon: LucideIcon }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="group flex min-w-0 items-center gap-4 rounded-card bg-surface p-4 transition-colors hover:bg-[var(--surface-2)] lg:p-5"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-fill text-label" aria-hidden>
        <Icon size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-headline text-label">{title}</span>
        <span className="block truncate text-footnote text-label-2">{detail}</span>
      </span>
      <ArrowUpRight size={18} className="shrink-0 text-label-3 transition-colors group-hover:text-[var(--blue-ink)]" aria-hidden />
    </a>
  );
}

export function AdminPlatform() {
  const health = usePlatformHealth();
  const list = [...(health.data ?? [])].sort((a, b) => {
    const ia = ORDER.indexOf(a.service);
    const ib = ORDER.indexOf(b.service);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const down = list.filter((s) => s.status !== 'UP');
  const allUp = list.length > 0 && down.length === 0;

  return (
    <Page title="Platform">
      <LargeTitle title="Platform" subtitle="The six MediLink services behind the gateway, checked every 15 seconds." />

      {health.isLoading ? (
        <div role="status" aria-label="Loading platform status">
          <Skeleton className="h-[92px] w-full" rounded="rounded-[22px]" />
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-[114px] sm:h-[168px]" rounded="rounded-card" />
            ))}
          </div>
        </div>
      ) : health.isError ? (
        <ErrorState message={errorText(health.error)} onRetry={() => health.refetch()} />
      ) : (
        <>
          <section
            aria-live="polite"
            data-testid="platform-summary"
            className="relative overflow-hidden rounded-[22px] bg-surface p-5 sm:p-6"
          >
            <div
              className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-60 blur-3xl"
              style={{ background: `color-mix(in srgb, ${allUp ? 'var(--green)' : 'var(--red)'} 22%, transparent)` }}
              aria-hidden
            />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[24px] font-bold leading-[30px] tracking-[-0.02em]" style={{ color: allUp ? 'var(--green-ink)' : 'var(--red-ink)' }}>
                  {allUp ? 'All services are up' : list.length === 0 ? 'No service reported' : `${down.length} of ${list.length} services ${down.length === 1 ? 'is' : 'are'} down`}
                </h2>
                <p className="mt-1 text-callout text-label-2">
                  {allUp
                    ? 'Donors, hospitals and pharmacies can use every feature.'
                    : `Features that rely on ${down.map((s) => services[s.service]?.name ?? s.service).join(', ')} answer with a clear error until it’s back.`}
                </p>
              </div>
              <p className="tabular text-footnote text-label-2">Updated {format(health.dataUpdatedAt, 'HH:mm:ss')}</p>
            </div>
          </section>

          <motion.ul role="list" aria-label="Services" variants={listVariants} initial="initial" animate="animate" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {list.map((s) => (
              <ServiceCard key={s.service} s={s} />
            ))}
          </motion.ul>
        </>
      )}

      <SectionHeader title="Tools" className="mt-9" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <ExternalCard href={SWAGGER_URL} title="API documentation" detail="Swagger, every service through the gateway" icon={BookOpenText} />
        <ExternalCard href={EUREKA_URL} title="Service registry" detail="Eureka, registered instances" icon={Network} />
      </div>
    </Page>
  );
}
