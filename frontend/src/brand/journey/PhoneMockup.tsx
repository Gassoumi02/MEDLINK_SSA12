import { useEffect, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { motion, useTransform, type MotionStyle, type MotionValue } from 'framer-motion';
import { ChevronLeft, MapPin } from 'lucide-react';
import type { Alert, BloodRequest, Slot } from '@/api/types';
import { nextDays } from '@/lib/format';
import { AlertRow } from '@/pages/donor/AlertRow';
import { NeedRow } from '@/pages/shared/NeedRow';
import { Badge, BrandMark, Button, DateStrip, DropGlyph, SlotGrid, UrgencyPill } from '@/ui';
import { sceneAt } from './timeline';

/** The phone renders the real app at its real size, then the whole screen is scaled down. */
const SCREEN_W = 375;
const SCREEN_H = 812;

/** Inside the mockup the app is always the light donor app at phone type sizes, whatever the page around it. */
export const appSurface = {
  '--body-size': '17px',
  '--body-leading': '22px',
  '--callout-size': '16px',
  '--callout-leading': '21px',
} as CSSProperties;

/** Keeps the real components out of the tab order and the accessibility tree (they are a picture here). */
export function useInert<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.setAttribute('inert', '');
  }, []);
  return ref;
}

const noop = () => {};

function StatusBar() {
  return (
    <div className="flex h-11 items-center justify-between px-7 pt-1 text-[15px] font-semibold text-label">
      <span className="tabular">08:14</span>
      <span className="flex items-center gap-1.5" aria-hidden>
        <span className="flex items-end gap-[2px]">
          {[5, 7, 9, 11].map((hgt) => (
            <span key={hgt} className="w-[3px] rounded-sm bg-label" style={{ height: hgt }} />
          ))}
        </span>
        <span className="ml-1 h-[11px] w-[22px] rounded-[3px] border border-label/60 p-[1.5px]">
          <span className="block h-full w-3/4 rounded-[1px] bg-label" />
        </span>
      </span>
    </div>
  );
}

function AlertScreen({ alert, need }: { alert: Alert; need: BloodRequest }) {
  return (
    <div className="h-full bg-bg">
      <StatusBar />
      <div className="flex items-center justify-between px-5 py-2">
        <BrandMark />
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--label-2)] text-[13px] font-semibold text-white">AT</span>
      </div>
      {/* The push notification that brought Amira here */}
      <div className="mx-3 mt-2 rounded-[22px] bg-surface p-3.5 shadow-float">
        <div className="flex items-center gap-2 text-footnote text-label-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-[7px] bg-[var(--pink-tint)]">
            <DropGlyph size={15} />
          </span>
          <span className="font-semibold text-label">MediLink</span>
          <span className="ml-auto">now</span>
        </div>
        <p className="mt-1.5 text-[15px] font-semibold leading-5 text-label">O− needed at Hôpital Charles Nicolle</p>
        <p className="text-[15px] leading-5 text-label">Critical. You are 1.8 km away. Tap to book a slot.</p>
      </div>
      <p className="px-5 pb-2 pt-6 text-[28px] font-bold tracking-tight text-label">Alerts</p>
      <ul className="mx-4 overflow-hidden rounded-card bg-surface">
        <AlertRow alert={alert} />
      </ul>
      <p className="px-5 pb-2 pt-6 text-[20px] font-semibold tracking-tight text-label">The need</p>
      <ul className="mx-4 overflow-hidden rounded-card bg-surface">
        <NeedRow need={need} showSite />
      </ul>
    </div>
  );
}

function BookingScreen({ slots, days, picked }: { slots: Slot[]; days: string[]; picked: MotionValue<number> }) {
  const tenOclock = slots.find((s) => s.start.endsWith('T10:00:00'))!.start;
  const chosen = useTransform(picked, (v) => (v > 0.5 ? 1 : 0));
  return (
    <div className="h-full bg-bg">
      <StatusBar />
      <div className="flex items-center gap-1 px-3 py-2 text-[17px] text-[var(--blue)]">
        <ChevronLeft size={22} aria-hidden />
        Alerts
      </div>
      <div className="px-5">
        <p className="text-[26px] font-bold leading-8 tracking-tight text-label">Hôpital Charles Nicolle</p>
        <div className="mt-2 flex items-center gap-2 text-[16px] text-label-2">
          <MapPin size={15} aria-hidden />
          <span className="tabular">1.8 km</span> from your home
          <UrgencyPill urgency="CRITICAL" />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <Badge group="O-" />
          <span className="text-[16px] text-label">4 units needed</span>
        </div>
      </div>
      <p className="px-5 pb-2 pt-5 text-[20px] font-semibold tracking-tight text-label">Book a slot</p>
      <div className="relative mx-4 rounded-card bg-surface p-4">
        <DateStrip days={days} value={days[0]} onChange={noop} />
        <div className="my-3 h-px bg-separator" />
        {/* Two real grids, before and after the pick: the swap is a cross-fade, not a re-render per frame. */}
        <div className="relative">
          <motion.div style={{ opacity: useTransform(chosen, (c) => 1 - c) }}>
            <SlotGrid slots={slots} value={undefined} onChange={noop} />
          </motion.div>
          <motion.div className="absolute inset-0" style={{ opacity: chosen }}>
            <SlotGrid slots={slots} value={tenOclock} onChange={noop} />
          </motion.div>
        </div>
        <motion.div className="mt-4" style={{ opacity: useTransform(picked, [0, 1], [0.45, 1]) }}>
          <Button size="lg" fullWidth tabIndex={-1}>
            Book 10:00, today
          </Button>
        </motion.div>
      </div>
    </div>
  );
}

/** A phone (rounded frame, notch) showing the real donor alert, then the real slot booking. Decorative. */
export function PhoneMockup({ progress, height, className, style }: { progress: MotionValue<number>; height: number; className?: string; style?: MotionStyle }) {
  const ref = useInert<HTMLDivElement>();
  const data = useMemo(() => {
    const now = new Date().toISOString();
    const day = nextDays(1)[0]!;
    const alert: Alert = { id: 'story', requestId: 'story', donorId: 1, siteId: 1, siteName: 'Hôpital Charles Nicolle', bloodGroup: 'O-', urgency: 'CRITICAL', distanceKm: 1.8, createdAt: now, read: false };
    const need: BloodRequest = {
      id: 'story', siteId: 1, siteName: 'Hôpital Charles Nicolle', latitude: null, longitude: null, bloodGroup: 'O-', quantity: 4,
      urgency: 'CRITICAL', status: 'OPEN', notes: null, neededBy: null, createdAt: now, updatedAt: now,
    };
    const slots: Slot[] = ['08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00', '14:00'].map((t, i) => ({
      start: `${day}T${t}:00`,
      end: `${day}T${t}:00`,
      remaining: [0, 1, 2, 2, 1, 2, 0, 2, 2][i]!,
    }));
    return { alert, need, slots, days: nextDays(5) };
  }, []);

  const booking = useTransform(progress, (p) => sceneAt(p).booking);
  const picked = useTransform(progress, (p) => sceneAt(p).slotPicked);
  const alertOpacity = useTransform(booking, (b) => 1 - b);
  const alertX = useTransform(booking, (b) => `${-18 * b}%`);
  const bookingX = useTransform(booking, (b) => `${18 * (1 - b)}%`);

  const width = Math.round(height * 0.49);
  const bezel = Math.max(5, Math.round(width * 0.035));
  const innerW = width - bezel * 2;
  const scale = innerW / SCREEN_W;
  const innerH = Math.round(SCREEN_H * scale);

  return (
    <motion.div
      ref={ref}
      aria-hidden
      className={className}
      style={{ width, height: innerH + bezel * 2, ...style }}
    >
      <div
        className="relative h-full w-full rounded-[18%/8.3%] bg-black shadow-[0_30px_80px_rgba(0,0,0,.55)] ring-1 ring-white/15"
        style={{ padding: bezel }}
      >
        <div
          data-theme="light"
          data-role="donor"
          className="relative h-full w-full overflow-hidden rounded-[15%/7%] bg-bg"
          style={{ ...appSurface, background: 'var(--bg)' }}
        >
          <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
            <div className="absolute left-0 top-0 origin-top-left" style={{ width: SCREEN_W, height: SCREEN_H, transform: `scale(${scale})` }}>
              <motion.div className="absolute inset-0" style={{ opacity: alertOpacity, x: alertX }}>
                <AlertScreen alert={data.alert} need={data.need} />
              </motion.div>
              <motion.div className="absolute inset-0" style={{ opacity: booking, x: bookingX }}>
                <BookingScreen slots={data.slots} days={data.days} picked={picked} />
              </motion.div>
            </div>
          </MemoryRouter>
          {/* Dynamic island */}
          <span className="absolute left-1/2 top-[1.6%] h-[3.4%] w-[30%] -translate-x-1/2 rounded-full bg-black" />
        </div>
      </div>
    </motion.div>
  );
}

export function Inert({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const ref = useInert<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className={className} style={style}>
      {children}
    </div>
  );
}
