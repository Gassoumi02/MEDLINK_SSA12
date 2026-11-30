import { useCallback, useEffect, useMemo, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { Cross, Hospital } from 'lucide-react';
import { DropGlyph, Button } from '@/ui';
import { rolePalette } from '@/brand/roles';
import type { SignupRole } from './signup';
import { PulseMap } from '@/brand/PulseMap';
import { HeartbeatLine } from '@/brand/HeartbeatLine';
import { brand } from '@/brand/tokens';
import type { LiveHospital, RouteTarget } from '@/brand/pulse-engine';
import { BLOOD_GROUPS, type BloodGroup } from '@/api/types';
import { usePublicNeeds } from '@/api/publicNeeds';
import { BloodQuestion, focusOnPlum } from './welcome/BloodQuestion';
import { StoryAct } from './welcome/StoryAct';
import { TUNIS_CENTRE, type YouAt } from './welcome/answers';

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

/** The three ways to join, each previewing its own theme (deep colour + glow) with one line on what the role does. */
const choices: Array<{ role: SignupRole; title: string; text: string; glyph: ReactNode }> = [
  { role: 'donor', title: 'Donor', text: 'Get an alert when a hospital near you needs your blood group.', glyph: <DropGlyph size={20} color={rolePalette.donor.glow} /> },
  {
    role: 'hospital',
    title: 'Hospital',
    text: 'Publish blood needs and reach compatible donors nearby.',
    glyph: <Hospital size={19} strokeWidth={2.1} color={rolePalette.hospital.glow} aria-hidden />,
  },
  {
    role: 'pharmacy',
    title: 'Pharmacy',
    text: 'Track your stock and share surplus medicines with hospitals.',
    glyph: <Cross size={19} strokeWidth={2.1} color={rolePalette.pharmacy.glow} fill={rolePalette.pharmacy.glow} fillOpacity={0.22} aria-hidden />,
  },
];

const hexA = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

/** The chosen group lasts for the visit. Storage can be blocked (private mode, previews): never let that break the page. */
export const GROUP_KEY = 'medilink.welcome.bloodGroup';
function readGroup(): BloodGroup | null {
  try {
    const v = window.sessionStorage.getItem(GROUP_KEY);
    return v && (BLOOD_GROUPS as readonly string[]).includes(v) ? (v as BloodGroup) : null;
  } catch {
    return null;
  }
}
function writeGroup(g: BloodGroup | null) {
  try {
    if (g) window.sessionStorage.setItem(GROUP_KEY, g);
    else window.sessionStorage.removeItem(GROUP_KEY);
  } catch {
    /* storage unavailable: the choice just lasts until reload */
  }
}

/** Height of the sticky top bar (h-14); the story sticks its stage below it. */
const TOP_BAR = 56;

/** Positions the map can show: a little wider than its window over northern Tunisia. */
const onMap = (lat: number, lng: number) => lat >= 35.3 && lat <= 37.5 && lng >= 8.6 && lng <= 11.4;

const reducedMotion = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * First screen for visitors who are not signed in, in three acts:
 * 1. the hero: the pulse map answers "What's your blood group?" (with live needs when the public summary answers),
 * 2. the story of one bag (lazy),
 * 3. "Join MediLink as" donor / hospital / pharmacy, and Sign in.
 */
export function Welcome({ onRegister, onLogin }: { onRegister: (role: SignupRole) => void; onLogin: () => void }) {
  // Overscroll and the area behind the page stay plum too.
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const prev = els.map((el) => el.style.backgroundColor);
    els.forEach((el) => (el.style.backgroundColor = brand.venous));
    return () => els.forEach((el, i) => (el.style.backgroundColor = prev[i] ?? ''));
  }, []);

  const [group, setGroup] = useState<BloodGroup | null>(readGroup);
  const [you, setYou] = useState<YouAt>(TUNIS_CENTRE);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteTarget[]>([]);
  const { summary } = usePublicNeeds();

  const choose = useCallback((g: BloodGroup | null) => {
    setGroup(g);
    writeGroup(g);
  }, []);

  const locate = () => {
    if (!('geolocation' in navigator)) {
      setLocationNote('This browser can’t share a location, so the map uses Tunis centre.');
      return;
    }
    setLocating(true);
    setLocationNote(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        if (onMap(coords.latitude, coords.longitude)) {
          setYou({ lat: coords.latitude, lng: coords.longitude, device: true });
          setLocationNote(null);
        } else {
          setLocationNote('You’re outside the area this map shows, so it uses Tunis centre.');
        }
      },
      () => {
        setLocating(false);
        setLocationNote('Location is off, so the map uses Tunis centre. You can allow it in your browser settings.');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 },
    );
  };

  const focus = useMemo(() => (group ? { bloodGroup: group, you: { lat: you.lat, lng: you.lng } } : null), [group, you.lat, you.lng]);
  const liveHospitals = useMemo<LiveHospital[] | null>(
    () => summary?.hospitals.map((h) => ({ name: h.siteName, lat: h.latitude, lng: h.longitude, needs: h.needs })) ?? null,
    [summary],
  );

  const toStory = (e: MouseEvent<HTMLAnchorElement>) => {
    const story = document.getElementById('how-it-works');
    if (!story) return;
    e.preventDefault();
    story.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="relative isolate min-h-dvh" style={plum}>
      <a
        href="#blood-group"
        onClick={() => setTimeout(() => document.getElementById('blood-group')?.focus(), 0)}
        className="sr-only z-50 rounded-[12px] px-4 py-2.5 text-[15px] font-semibold focus:not-sr-only focus:fixed focus:left-4 focus:top-3"
        style={{ background: brand.onPlum, color: brand.venous }}
      >
        Skip to the blood group question
      </a>

      {/* Top bar: sticky and translucent; it overlaps the hero (negative margin) so the map runs under it. */}
      <header
        className="sticky top-0 z-40 -mb-14 flex h-14 items-center justify-between gap-3 px-[var(--gutter)] backdrop-blur-xl backdrop-saturate-150"
        style={{ background: 'rgba(42,7,20,.62)', boxShadow: 'inset 0 -1px 0 rgba(255,244,246,.07)' }}
      >
        <span className="inline-flex items-center gap-1.5">
          <DropGlyph size={24} color={brand.arterialGlow} />
          <span className="text-[19px] font-semibold tracking-[-0.02em]">MediLink</span>
        </span>
        <nav aria-label="Welcome" className="flex items-center gap-1 sm:gap-2">
          <a
            href="#how-it-works"
            onClick={toStory}
            className={`rounded-[12px] px-2.5 py-2 text-[15px] font-medium text-[var(--on-plum-2)] transition-colors hover:text-[var(--on-plum)] sm:px-3 ${focusOnPlum}`}
          >
            How it works
          </a>
          <button
            type="button"
            onClick={onLogin}
            className={`h-9 rounded-[12px] px-3.5 text-[15px] font-semibold transition-[filter] hover:brightness-125 ${focusOnPlum}`}
            style={{ background: 'rgba(255,244,246,.1)', boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.16)' }}
          >
            Sign in
          </button>
        </nav>
      </header>

      <main>
        {/* ACT 1: the hero. */}
        <section aria-labelledby="welcome-title" className="relative isolate overflow-hidden">
          {/* Map: top part on phones, full bleed from lg with Greater Tunis upper-right. */}
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[40dvh] min-h-[300px] lg:inset-0 lg:h-auto" aria-hidden="true">
            <div className="absolute inset-0 [background:radial-gradient(60%_55%_at_50%_45%,var(--venous-2),transparent_70%)] lg:[background:radial-gradient(42%_60%_at_70%_36%,var(--venous-2),transparent_72%)]" />
            <PulseMap className="relative h-full w-full" insetTop={56} focus={focus} liveHospitals={liveHospitals} onRoutes={setRoutes} />
            {/* Phone: the map melts into the plum under it. Desktop: keep the text corner calm. */}
            <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[var(--venous)] to-transparent lg:hidden" />
            <div className="absolute inset-0 hidden lg:block lg:[background:radial-gradient(64%_74%_at_0%_100%,var(--venous)_24%,transparent_72%)]" />
          </div>

          <div className="flex min-h-dvh flex-col justify-end px-[var(--gutter)] pb-10 pt-[calc(max(40dvh,300px)-8px)] lg:pb-12 lg:pt-28">
            <h1 id="welcome-title" className="max-w-[11ch] text-[40px] font-bold leading-[1.02] tracking-[-0.03em] sm:text-[56px] lg:text-[72px]">
              Give blood where it counts
            </h1>
            <HeartbeatLine className="mr-[calc(-1*var(--gutter))] mt-3 lg:mt-4" spikeAt={20} />
            <p className="mt-2 max-w-[31rem] text-[17px] leading-[24px] text-[var(--on-plum-2)] lg:mt-3">
              When a hospital near you runs short of your blood group, MediLink alerts you first and books you a slot in seconds.
            </p>
            <div className="mt-6 sm:mt-8 lg:mt-9">
              <BloodQuestion
                value={group}
                onChange={choose}
                you={you}
                locating={locating}
                locationNote={locationNote}
                onUseLocation={locate}
                summary={summary}
                routes={routes}
                onBecomeDonor={() => onRegister('donor')}
              />
            </div>
          </div>
        </section>

        {/* ACT 2: the journey of one bag. */}
        <StoryAct id="how-it-works" stickyTop={TOP_BAR} />

        {/* ACT 3: join. */}
        <section aria-labelledby="welcome-join" className="px-[var(--gutter)] pb-16 pt-16 lg:pb-24 lg:pt-20">
          <h2 id="welcome-join" className="text-[28px] font-bold leading-[32px] tracking-[-0.02em] lg:text-[36px] lg:leading-[40px]">
            Join MediLink as
          </h2>
          <ul className="mt-6 grid max-w-[880px] gap-2.5 sm:grid-cols-3 sm:gap-3">
            {choices.map((c) => {
              const p = rolePalette[c.role];
              return (
                <li key={c.role}>
                  <button
                    type="button"
                    onClick={() => onRegister(c.role)}
                    aria-labelledby={`join-${c.role}`}
                    aria-describedby={`join-${c.role}-text`}
                    data-role-choice={c.role}
                    className={`group relative flex h-full w-full items-start gap-3 rounded-[16px] p-4 text-left transition-[box-shadow,filter] duration-150 hover:brightness-[.92] sm:flex-col sm:gap-3 sm:p-[18px] ${focusOnPlum}`}
                    style={{
                      background: `linear-gradient(160deg, ${p.hero2}, ${p.hero} 78%)`,
                      boxShadow: `inset 0 0 0 1px ${hexA(p.glow, 0.26)}, inset 0 1px 0 ${hexA(p.glow, 0.32)}`,
                    }}
                  >
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ background: hexA(p.glow, 0.14), boxShadow: `0 0 18px ${hexA(p.glow, 0.28)}` }}
                      aria-hidden
                    >
                      {c.glyph}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span id={`join-${c.role}`} className="text-[17px] font-semibold leading-[22px]">
                        {c.title}
                      </span>
                      <span id={`join-${c.role}-text`} className="text-[14px] leading-[19px] text-[var(--on-plum-2)]">
                        {c.text}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <Button
              size="lg"
              variant="gray"
              onClick={onLogin}
              className={focusOnPlum}
              style={{ background: 'rgba(255,244,246,.1)', color: brand.onPlum, boxShadow: 'inset 0 0 0 1px rgba(255,244,246,.16)' }}
            >
              Sign in
            </Button>
            <p className="max-w-[31rem] text-[13px] leading-[18px] text-[var(--on-plum-2)]">Admins sign in with the account MediLink gave them.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
