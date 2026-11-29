import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, LocateFixed } from 'lucide-react';
import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';
import type { PublicNeedsSummary } from '@/api/publicNeeds';
import type { RouteTarget } from '@/brand/pulse-engine';
import { groupLabel, groupSpoken } from '@/lib/bloodCompat';
import { brand } from '@/brand/tokens';
import { DropGlyph } from '@/ui';
import { answerLine, liveLine, type YouAt } from './answers';

/** Visible on plum: a crisp hairline inside the brief's 4 px Arterial-glow halo. */
export const focusOnPlum =
  'focus-visible:!shadow-[0_0_0_1.5px_rgba(255,244,246,.92),0_0_0_5.5px_rgba(255,55,95,.35)] focus-visible:!outline-none';

const km = (n: number) => (n < 10 ? `${n.toFixed(1)} km` : `${Math.round(n)} km`);

/**
 * Act 1: "What's your blood group?" Eight tiles on plum (radio group: arrows, Home / End; choosing follows focus),
 * "I don't know" with a short explainer, and the answer: the ABO/Rh line, the live line, "Become a donor".
 */
export function BloodQuestion({
  value,
  onChange,
  you,
  locating,
  locationNote,
  onUseLocation,
  summary,
  routes,
  onBecomeDonor,
}: {
  value: BloodGroup | null;
  onChange: (g: BloodGroup | null) => void;
  you: YouAt;
  locating: boolean;
  locationNote: string | null;
  onUseLocation: () => void;
  /** The live public summary, or null when it is not live (the map falls back to the demo hospitals). */
  summary: PublicNeedsSummary | null;
  /** The hospitals the map draws a route to (from the engine), shown only when the data is live. */
  routes: RouteTarget[];
  onBecomeDonor: () => void;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const [explain, setExplain] = useState(false);
  const explainId = useId();
  const index = value ? BLOOD_GROUPS.indexOf(value) : -1;

  const choose = (g: BloodGroup) => {
    setExplain(false);
    onChange(g);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const focused = refs.current.findIndex((el) => el === document.activeElement);
    const from = focused >= 0 ? focused : Math.max(index, 0);
    const n = BLOOD_GROUPS.length;
    const moves: Record<string, number> = { ArrowRight: from + 1, ArrowDown: from + 1, ArrowLeft: from - 1, ArrowUp: from - 1, Home: 0, End: n - 1 };
    if (!(e.key in moves)) return;
    e.preventDefault();
    const next = ((moves[e.key]! % n) + n) % n;
    choose(BLOOD_GROUPS[next]!);
    refs.current[next]?.focus();
  };

  const liveRoutes = summary ? routes.filter((r) => r.live) : [];

  return (
    <div>
      <h2 id="blood-group" tabIndex={-1} className="text-[20px] font-semibold leading-[26px] tracking-[-0.01em] outline-none sm:text-[22px]">
        What’s your blood group?
      </h2>

      <div className="mt-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:gap-5">
        <div
          role="radiogroup"
          aria-labelledby="blood-group"
          onKeyDown={onKeyDown}
          className="grid w-full max-w-[420px] grid-cols-4 gap-2 sm:max-w-[560px] sm:grid-cols-8 lg:w-auto"
        >
          {BLOOD_GROUPS.map((g, i) => {
            const selected = g === value;
            return (
              <button
                key={g}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={groupSpoken(g)}
                tabIndex={selected || (index < 0 && i === 0) ? 0 : -1}
                onClick={() => choose(g)}
                data-group={g}
                className={`tabular relative flex h-[52px] items-center justify-center rounded-[14px] text-[21px] font-bold tracking-[-0.02em] transition-[background-color,box-shadow,transform] duration-150 active:scale-[.96] sm:h-[60px] sm:w-[62px] ${focusOnPlum} ${
                  selected ? 'text-white' : 'text-[var(--on-plum)] hover:bg-[rgba(255,244,246,.12)]'
                }`}
                style={
                  selected
                    ? { background: brand.arterial, boxShadow: 'inset 0 1px 0 rgba(255,255,255,.22), 0 6px 24px rgba(211,0,63,.45)' }
                    : { background: 'rgba(255,244,246,.06)', boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.14)' }
                }
              >
                {groupLabel(g)}
                {selected && <Check size={12} strokeWidth={3.2} className="absolute right-2 top-2 opacity-90" aria-hidden />}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-expanded={explain}
          aria-controls={explainId}
          onClick={() => {
            const open = !explain;
            setExplain(open);
            if (open) onChange(null);
          }}
          className={`self-start rounded-[10px] px-1 py-1 text-[15px] font-medium text-[var(--on-plum)] underline decoration-[rgba(255,244,246,.35)] underline-offset-4 hover:decoration-[var(--on-plum)] lg:self-center ${focusOnPlum}`}
        >
          I don’t know
        </button>
      </div>

      <div id={explainId} hidden={!explain} className="mt-3 max-w-[34rem] rounded-[16px] p-4 text-[15px] leading-[21px] text-[var(--on-plum-2)]" style={{ background: 'rgba(255,244,246,.06)', boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.12)' }}>
        <p>
          <span className="font-semibold text-[var(--on-plum)]">It’s on your donor card, a past blood test or your health booklet.</span> Never been
          tested? Every donation is tested for its group, so your first one tells you. You can add it to MediLink afterwards.
        </p>
      </div>

      {/* The answer. Space is kept for it so choosing a group never moves the page. */}
      <div className={`mt-4 ${explain ? '' : 'min-h-[104px] sm:min-h-[92px]'}`}>
        <div aria-live="polite" aria-atomic="true" data-testid="blood-answer">
          {value && (
            <>
              <p className="max-w-[36rem] text-[17px] font-semibold leading-[24px]">{answerLine(value)}</p>
              {summary && (
                <p className="mt-1 flex max-w-[36rem] items-start gap-2 text-[15px] leading-[21px] text-[var(--on-plum-2)]" data-testid="live-line">
                  <LiveDot />
                  <span>{liveLine(value, summary, you)}</span>
                </p>
              )}
            </>
          )}
        </div>
        {/* Where the map's routes go (from the engine, after the answer): live data only, not re-announced. */}
        {value && liveRoutes.length > 0 && (
          <p className="mt-1 max-w-[36rem] text-[13px] leading-[18px] text-[var(--on-plum-2)]" data-testid="nearest">
            Nearest: {liveRoutes.map((r) => `${r.name} (${km(r.km)})`).join(', ')}
          </p>
        )}
        {!value && !explain && (
          <p className="max-w-[34rem] text-[15px] leading-[21px] text-[var(--on-plum-2)]">
            Choose yours and the map shows the hospitals your blood can help.
          </p>
        )}
        {value && (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={onBecomeDonor}
              className={`inline-flex h-11 items-center gap-2 rounded-[14px] px-4 text-[16px] font-semibold text-[var(--on-plum)] transition-[filter] hover:brightness-125 ${focusOnPlum}`}
              style={{ background: 'rgba(255,244,246,.1)', boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.18)' }}
            >
              <DropGlyph size={16} color={brand.arterialGlow} />
              Become a donor
            </button>
            {!you.device && (
              <button
                type="button"
                onClick={onUseLocation}
                disabled={locating}
                className={`inline-flex h-11 items-center gap-1.5 rounded-[12px] px-1.5 text-[15px] font-medium text-[var(--on-plum-2)] hover:text-[var(--on-plum)] disabled:opacity-60 ${focusOnPlum}`}
              >
                <LocateFixed size={16} strokeWidth={2.2} aria-hidden />
                {locating ? 'Finding you…' : 'Use my location'}
              </button>
            )}
            {locationNote && (
              <p role="status" className="basis-full text-[13px] leading-[18px] text-[var(--on-plum-2)]">
                {locationNote}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** Shown only when the numbers come from the live summary. */
export function LiveDot() {
  return (
    <span className="mt-[3px] inline-flex shrink-0 items-center gap-1.5 text-[13px] font-semibold leading-[15px] text-[var(--on-plum)]" data-testid="live-dot">
      <span className="relative flex h-2 w-2" aria-hidden>
        <span className="absolute inset-0 rounded-full opacity-60 motion-safe:animate-ping" style={{ background: brand.arterialGlow }} />
        <span className="relative h-2 w-2 rounded-full" style={{ background: brand.arterialGlow }} />
      </span>
      Live
    </span>
  );
}
