import { useId, useRef, type KeyboardEvent } from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';
import { canGiveTo, canReceiveFrom, groupLabel, groupSpoken, listGroups } from '@/lib/bloodCompat';
import { cn } from './cn';
import { FieldError } from './TextField';

/**
 * What the chips under the grid say:
 * - `donor`: "Can give to" and "Can receive from" (onboarding, profile)
 * - `need`: "Compatible donors", the groups that can give to a patient of this group (New need)
 * - `stock`: "Can give to", who a surplus unit can go to (surplus)
 * - `none`: no chips
 */
export type CompatibilityMode = 'donor' | 'need' | 'stock' | 'none';

interface Row {
  label: string;
  groups: BloodGroup[];
}

export function compatibilityRows(g: BloodGroup, mode: CompatibilityMode): Row[] {
  if (mode === 'donor')
    return [
      { label: 'Can give to', groups: canGiveTo(g) },
      { label: 'Can receive from', groups: canReceiveFrom(g) },
    ];
  if (mode === 'need') return [{ label: 'Compatible donors', groups: canReceiveFrom(g) }];
  if (mode === 'stock') return [{ label: 'Can give to', groups: canGiveTo(g) }];
  return [];
}

const placeholder: Record<CompatibilityMode, string> = {
  donor: 'Choose a blood type to see who it can help.',
  need: 'Choose a blood group to see which donors can give.',
  stock: 'Choose a blood group to see who it can go to.',
  none: '',
};

function note(g: BloodGroup, mode: CompatibilityMode): string | undefined {
  if (mode === 'donor' && g === 'O-') return 'O− is the universal donor: hospitals call on it first in emergencies.';
  if (mode === 'donor' && g === 'AB+') return 'AB+ can receive from every group.';
  if (mode === 'need' && g === 'O-') return 'Only O− donors can give to an O− patient, so fewer donors are alerted.';
  return undefined;
}

/** What a screen reader hears after a choice. */
export function compatibilityAnnouncement(g: BloodGroup, mode: CompatibilityMode): string {
  const parts = compatibilityRows(g, mode).map((r) => {
    const list = listGroups(r.groups, true);
    return `${r.label} ${r.groups.length === 1 ? `${list} only` : list}.`;
  });
  return [`${groupSpoken(g)} selected.`, ...parts].join(' ');
}

/**
 * The signature control: the 8 blood groups as large tiles (radio group: arrows move and select, Home / End),
 * the chosen one in Arterial, and under the grid the compatibility chips from the full ABO/Rh table.
 */
export function BloodGroupPicker({
  value,
  onChange,
  ariaLabel = 'Blood type',
  size = 'lg',
  compatibility = 'donor',
  error,
  className,
}: {
  value: BloodGroup | undefined;
  onChange: (g: BloodGroup) => void;
  ariaLabel?: string;
  size?: 'md' | 'lg';
  compatibility?: CompatibilityMode;
  /** Shown under the grid (role=alert) while nothing is chosen, e.g. "Choose the blood group you need." */
  error?: string;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const errorId = useId();
  const index = value ? BLOOD_GROUPS.indexOf(value) : -1;
  const showError = !!error && !value;

  const select = (i: number) => {
    const n = BLOOD_GROUPS.length;
    const next = ((i % n) + n) % n;
    onChange(BLOOD_GROUPS[next]!);
    refs.current[next]?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Move from the focused tile (the first one while nothing is chosen).
    const focused = refs.current.findIndex((el) => el === document.activeElement);
    const from = focused >= 0 ? focused : Math.max(index, 0);
    const moves: Record<string, number> = { ArrowRight: from + 1, ArrowLeft: from - 1, ArrowDown: from + 4, ArrowUp: from - 4, Home: 0, End: 7 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    select(moves[e.key]!);
  };

  const rows = value ? compatibilityRows(value, compatibility) : [];
  const extra = value ? note(value, compatibility) : undefined;

  return (
    <div className={className}>
      <div
        role="radiogroup"
        aria-label={ariaLabel}
        aria-describedby={showError ? errorId : undefined}
        aria-invalid={showError || undefined}
        onKeyDown={onKeyDown}
        className={cn('grid grid-cols-4', size === 'lg' ? 'gap-2.5' : 'gap-2')}
      >
        {BLOOD_GROUPS.map((g, i) => {
          const selected = g === value;
          return (
            <motion.button
              key={g}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={g}
              tabIndex={selected || (index < 0 && i === 0) ? 0 : -1}
              whileTap={{ scale: 0.95 }}
              initial={false}
              animate={selected ? { scale: [0.95, 1.02, 1] } : { scale: 1 }}
              transition={{ duration: 0.28, ease: [0.25, 0.1, 0.25, 1] }}
              onClick={() => onChange(g)}
              data-selected={selected || undefined}
              className={cn(
                'tabular relative flex items-center justify-center font-bold tracking-[-0.02em] transition-colors duration-150 focus-visible:shadow-focus',
                size === 'lg' ? 'h-[76px] rounded-[18px] text-[26px]' : 'h-14 rounded-control text-[20px]',
                selected ? 'text-white' : 'bg-fill text-label hover:bg-[var(--fill-strong)]',
                showError && 'shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--red)_55%,transparent)]',
              )}
              style={selected ? { background: 'var(--pink-fill)' } : undefined}
            >
              {groupLabel(g)}
              {selected && (
                <Check
                  size={size === 'lg' ? 14 : 12}
                  strokeWidth={3.2}
                  className={cn('absolute opacity-90', size === 'lg' ? 'right-2.5 top-2.5' : 'right-2 top-2')}
                  aria-hidden
                />
              )}
            </motion.button>
          );
        })}
      </div>

      {showError && (
        <div role="alert" className="mt-2.5">
          <FieldError id={errorId}>{error}</FieldError>
        </div>
      )}

      {compatibility !== 'none' && (
        <div className="mt-4" data-testid="compatibility">
          <p className="sr-only" aria-live="polite" aria-atomic="true">
            {value ? compatibilityAnnouncement(value, compatibility) : ''}
          </p>
          {value ? (
            <dl className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,auto)_minmax(0,1fr)] sm:gap-y-2.5">
              {rows.map((r) => (
                <div key={r.label} className="contents">
                  <dt className="whitespace-nowrap px-1 pt-[5px] text-footnote font-medium text-label-2">{r.label}</dt>
                  <dd className="mb-2 min-w-0 last:mb-0 sm:mb-0">
                    <ul role="list" aria-label={r.label} className="flex flex-wrap gap-1.5" data-testid={`compat-${r.label}`}>
                        {r.groups.map((x, k) => (
                          <motion.li
                            key={`${value}-${x}`}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0, transition: { delay: k * 0.03, duration: 0.18 } }}
                            className="tabular inline-flex h-7 min-w-[38px] items-center justify-center rounded-full px-2 text-footnote font-bold"
                            style={{ background: 'var(--pink-tint)', color: 'var(--pink-ink)' }}
                          >
                            {groupLabel(x)}
                          </motion.li>
                        ))}
                    </ul>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="px-1 text-footnote text-label-2">{placeholder[compatibility]}</p>
          )}
          {extra && <p className="mt-3 px-1 text-footnote text-label-2">{extra}</p>}
        </div>
      )}
    </div>
  );
}
