import { motion } from 'framer-motion';
import type { BloodGroup, Eligibility } from '@/api/types';
import { daysUntil, formatDate } from '@/lib/format';
import { Badge, DropGlyph, ErrorState, Skeleton } from '@/ui';

export const DONATION_INTERVAL_DAYS = 56;

/**
 * The 56-day ring. It fills as the donor recovers since their last donation;
 * full and green means they can give again.
 */
function RecoveryRing({ progress, eligible, daysLeft }: { progress: number; eligible: boolean; daysLeft: number }) {
  const size = 132;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = eligible ? 'var(--green)' : 'var(--orange)';
  return (
    <div className="relative h-[100px] w-[100px] shrink-0 sm:h-[132px] sm:w-[132px]">
      <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`color-mix(in srgb, ${color} 34%, var(--fill-strong))`} strokeWidth={stroke} />
        {progress >= 0.03 && (<motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - Math.min(1, progress)) }}
          transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
        />)}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {eligible ? (
          <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.7, type: 'spring', stiffness: 300, damping: 18 }}>
            <DropGlyph size={40} color="var(--green)" />
          </motion.span>
        ) : (
          <>
            <span className="tabular text-[28px] font-bold leading-none tracking-tight text-label sm:text-[34px]">{daysLeft}</span>
            <span className="mt-1 text-caption font-medium text-label-2">{daysLeft === 1 ? 'day left' : 'days left'}</span>
          </>
        )}
      </div>
    </div>
  );
}

export function EligibilityCard({
  eligibility,
  bloodGroup,
  isLoading,
  error,
  onRetry,
}: {
  eligibility: Eligibility | undefined;
  bloodGroup: BloodGroup | null | undefined;
  isLoading: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  if (isLoading) {
    return (
      <div className="flex items-center gap-6 rounded-[22px] bg-surface p-6" role="status" aria-label="Loading eligibility">
        <Skeleton className="h-[132px] w-[132px]" rounded="rounded-full" />
        <div className="flex-1 space-y-3">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }
  if (error || !eligibility) return <ErrorState message={error ?? 'Eligibility is unavailable.'} onRetry={onRetry} />;

  const { eligible, lastDonationDate, nextEligibleDate } = eligibility;
  const daysLeft = nextEligibleDate ? Math.max(0, daysUntil(nextEligibleDate)) : 0;
  const progress = eligible ? 1 : 1 - daysLeft / DONATION_INTERVAL_DAYS;
  const tint = eligible ? 'var(--green)' : 'var(--orange)';

  return (
    <section
      aria-label="Eligibility"
      data-testid="eligibility-card"
      data-eligible={eligible}
      className="relative overflow-hidden rounded-[22px] bg-surface p-5 sm:p-7"
    >
      <div
        className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full opacity-60 blur-3xl"
        style={{ background: `color-mix(in srgb, ${tint} 22%, transparent)` }}
        aria-hidden
      />
      <div className="relative flex flex-col gap-5 min-[340px]:flex-row min-[340px]:items-center sm:gap-6">
        <RecoveryRing progress={progress} eligible={eligible} daysLeft={daysLeft} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[24px] font-bold leading-[29px] tracking-[-0.02em] sm:text-[28px] sm:leading-[34px]" style={{ color: eligible ? 'var(--green-ink)' : 'var(--orange-ink)' }}>
            {eligible ? 'You can donate' : `Next donation from ${formatDate(nextEligibleDate!, 'd MMMM')}`}
          </h2>
          <p className="mt-2 max-w-[44ch] text-body text-label-2">
            {eligible
              ? 'Your body has fully recovered. Hospitals near you can count on you today.'
              : 'Your body is rebuilding its red cells. The ring fills as you recover.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-footnote text-label-2">
            {bloodGroup && (
              <span className="inline-flex items-center gap-2">
                <Badge group={bloodGroup} size="sm" />
                Your blood type
              </span>
            )}
            <span>{lastDonationDate ? `Last donation ${formatDate(lastDonationDate, 'd MMM yyyy')}` : 'No donation recorded yet'}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
