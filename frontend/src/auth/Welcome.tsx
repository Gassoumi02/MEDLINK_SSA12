import { useEffect, type CSSProperties } from 'react';
import { DropGlyph, Button } from '@/ui';
import { PulseMap } from '@/brand/PulseMap';
import { HeartbeatLine } from '@/brand/HeartbeatLine';
import { brand } from '@/brand/tokens';

/** The welcome is always plum, whatever the app theme: fixed first-impression tokens, scoped to this page. */
const plum = {
  '--venous': brand.venous,
  '--venous-2': brand.venous2,
  '--on-plum': brand.onPlum,
  '--on-plum-2': brand.onPlum2,
  '--gutter': 'clamp(16px, 4.5vw, 64px)',
  background: brand.venous,
  color: brand.onPlum,
  colorScheme: 'dark',
} as CSSProperties;

/** Visible on plum: a crisp hairline inside the brief's 4 px Arterial-glow halo. */
const focusOnPlum =
  'focus-visible:!shadow-[0_0_0_1.5px_rgba(255,244,246,.92),0_0_0_5.5px_rgba(255,55,95,.35)] focus-visible:!outline-none';

const steps = [
  { title: 'A hospital posts a need', text: 'O− for an emergency at Charles Nicolle.', color: brand.arterialGlow },
  { title: 'Nearby donors get an alert', text: 'Compatible donors, nearest first.', color: brand.oxygenLight },
  { title: 'The donation reaches the stock', text: 'Recorded the moment it is given.', color: brand.onPlum },
];

/** First screen for visitors who are not signed in: the pulse map behind a bottom-left headline. */
export function Welcome({ onRegister, onLogin }: { onRegister: () => void; onLogin: () => void }) {
  // Overscroll and the area behind the page stay plum too.
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const prev = els.map((el) => el.style.backgroundColor);
    els.forEach((el) => (el.style.backgroundColor = brand.venous));
    return () => els.forEach((el, i) => (el.style.backgroundColor = prev[i] ?? ''));
  }, []);

  return (
    <main className="relative isolate min-h-dvh overflow-hidden" style={plum}>
      {/* Map: top half on phones, full bleed from lg with Greater Tunis upper-right. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[50dvh] min-h-[340px] lg:inset-0 lg:h-auto" aria-hidden="true">
        <div className="absolute inset-0 [background:radial-gradient(60%_55%_at_50%_45%,var(--venous-2),transparent_70%)] lg:[background:radial-gradient(42%_60%_at_70%_36%,var(--venous-2),transparent_72%)]" />
        <PulseMap className="relative h-full w-full" insetTop={44} />
        {/* Phone: the map melts into the plum under it. Desktop: keep the text corner calm. */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[var(--venous)] to-transparent lg:hidden" />
        <div className="absolute inset-0 hidden lg:block lg:[background:radial-gradient(70%_70%_at_0%_100%,var(--venous)_20%,transparent_70%)]" />
      </div>

      <header className="absolute left-0 top-0 px-[var(--gutter)] pt-5 lg:pt-9">
        <span className="inline-flex items-center gap-1.5">
          <DropGlyph size={26} color={brand.arterialGlow} />
          <span className="text-[20px] font-semibold tracking-[-0.02em]">MediLink</span>
        </span>
      </header>

      <div className="flex min-h-dvh flex-col justify-end px-[var(--gutter)] pb-8 pt-[calc(max(50dvh,340px)-8px)] lg:pb-14 lg:pt-28">
        <h1 className="max-w-[11ch] text-[40px] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[56px] lg:text-[72px]">
          Give blood where it counts
        </h1>
        <HeartbeatLine className="mr-[calc(-1*var(--gutter))] mt-4 lg:mt-5" spikeAt={20} />
        <p className="mt-3 max-w-[31rem] text-[17px] leading-[24px] text-[var(--on-plum-2)] lg:mt-4">
          When a hospital near you runs short of your blood group, MediLink alerts you first and books you a slot in seconds.
        </p>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row">
          <Button size="lg" onClick={onRegister} className={focusOnPlum} style={{ background: brand.arterial, color: '#fff' }}>
            Create donor account
          </Button>
          <Button
            size="lg"
            variant="gray"
            onClick={onLogin}
            className={focusOnPlum}
            style={{ background: 'rgba(255,244,246,.1)', color: brand.onPlum, boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.16)' }}
          >
            Sign in
          </Button>
        </div>
        <p className="mt-4 max-w-[31rem] text-[13px] leading-[18px] text-[var(--on-plum-2)]">
          Hospitals, pharmacies and admins sign in with the account MediLink gave them.
        </p>

        <section aria-labelledby="welcome-sequence" className="mt-12 max-w-[1040px] lg:mt-16">
          <h2 id="welcome-sequence" className="text-[15px] font-semibold text-[var(--on-plum-2)]">
            How a donation travels
          </h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3 sm:gap-6 lg:grid-cols-[repeat(3,auto)] lg:justify-start lg:gap-x-12">
            {steps.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold tabular-nums"
                  style={{ color: s.color, boxShadow: `inset 0 0 0 1.5px ${s.color}` }}
                >
                  {i + 1}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="text-[15px] font-semibold leading-[20px]">{s.title}</span>
                  <span className="text-[15px] leading-[20px] text-[var(--on-plum-2)]">{s.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
