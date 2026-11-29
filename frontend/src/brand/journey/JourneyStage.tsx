import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useTransform, type MotionValue } from 'framer-motion';
import type { BloodRequest } from '@/api/types';
import { brand } from '@/brand/tokens';
import { NeedRow } from '@/pages/shared/NeedRow';
import { DropGlyph, StatTile } from '@/ui';
import { AMIRA } from './geo';
import { MapScene } from './MapScene';
import { Inert, PhoneMockup, appSurface } from './PhoneMockup';
import { finalScreen, layoutFor, sceneAt, stockAt } from './timeline';

function useStageSize(fallback: { w: number; h: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry!.contentRect;
      if (r.width > 0 && r.height > 0) setSize((s) => (Math.abs(s.w - r.width) < 1 && Math.abs(s.h - r.height) < 1 ? s : { w: Math.round(r.width), h: Math.round(r.height) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** The O− tile of the hospital's stock, counting 2 → 3 when the donation is recorded. */
export function StockCounter({ progress }: { progress: MotionValue<number> }) {
  const [count, setCount] = useState(() => stockAt(progress.get()));
  useMotionValueEvent(progress, 'change', (p) => setCount(stockAt(p)));
  return (
    <StatTile
      tone="accent"
      icon={<DropGlyph size={16} color={brand.arterial} />}
      label="O− in stock"
      unit="units"
      className="shadow-float"
      value={
        <motion.span key={count} data-testid="journey-stock-count" className="inline-block" initial={{ y: -10, opacity: 0.2 }} animate={{ y: 0, opacity: 1 }}>
          {count}
        </motion.span>
      }
    />
  );
}

/**
 * The sticky picture of the story: map, need card, phone and stock tile, all functions of `progress`.
 * Purely decorative (`aria-hidden`); the captions carry the meaning.
 */
export function JourneyStage({ progress, className }: { progress: MotionValue<number>; className?: string }) {
  const [ref, size] = useStageSize({ w: 800, h: 800 });
  const layout = useMemo(() => layoutFor(size.w, size.h), [size.w, size.h]);
  const amira = useMemo(() => finalScreen(AMIRA, layout), [layout]);
  const need = useMemo<BloodRequest>(() => {
    const now = new Date().toISOString();
    return { id: 'story', siteId: 1, siteName: 'Hôpital Charles Nicolle', latitude: null, longitude: null, bloodGroup: 'O-', quantity: 4, urgency: 'CRITICAL', status: 'OPEN', notes: null, neededBy: null, createdAt: now, updatedAt: now };
  }, []);

  const narrow = layout.narrow;
  const card = useTransform(progress, (p) => {
    const s = sceneAt(p);
    return narrow ? s.card * (1 - Math.min(1, s.phone * 1.6)) : s.card;
  });
  const cardY = useTransform(card, (c) => -18 * (1 - c));
  const amiraLabel = useTransform(progress, (p) => sceneAt(p).lit[0]! * (1 - sceneAt(p).stock));
  const phone = useTransform(progress, (p) => sceneAt(p).phone);
  const phoneX = useTransform(phone, (v) => `${(1 - v) * 70}%`);
  const stock = useTransform(progress, (p) => sceneAt(p).stock);
  const stockY = useTransform(stock, (v) => 16 * (1 - v));
  const drop = useTransform(progress, (p) => sceneAt(p).drop);
  const dropOpacity = useTransform(drop, [0, 0.1, 0.85, 1], [0, 1, 1, 0]);
  const dropY = useTransform(drop, (d) => d * 46 * layout.k);

  const k = layout.k;
  const pin = { left: layout.hx, top: layout.hy };
  // Keep the need card inside the stage on narrow screens; the stem still lands on the hospital.
  const cardW = 352 * k;
  const shift = Math.min(Math.max(layout.hx - cardW / 2, 12), layout.w - cardW - 12) - (layout.hx - cardW / 2);

  return (
    <div ref={ref} aria-hidden className={className} style={{ position: 'relative', overflow: 'hidden' }}>
      <MapScene progress={progress} layout={layout} />

      {/* Amira's name next to her dot */}
      <motion.span
        className="absolute whitespace-nowrap text-[13px] font-semibold"
        style={{ left: amira[0] + 10, top: amira[1] + 6, color: brand.oxygenLight, opacity: amiraLabel }}
      >
        Amira
      </motion.span>

      {/* The need, pinned above the hospital */}
      <div className="absolute" style={pin}>
        <motion.div className="absolute bottom-0 left-0" style={{ opacity: card, y: cardY }}>
          <div style={{ transform: `translateX(calc(-50% + ${shift}px)) scale(${k})`, transformOrigin: '50% 100%' }}>
            <Inert className="w-[352px]" style={appSurface}>
              <div data-theme="light" data-role="hospital" className="overflow-hidden rounded-card bg-surface shadow-float">
                <p className="px-4 pt-3 text-footnote font-semibold text-[var(--accent-ink)]">Hôpital Charles Nicolle posted a need</p>
                <ul>
                  <NeedRow need={need} />
                </ul>
              </div>
              {/* Stem down to the hospital, clear of the donors around it */}
              <span className="mx-auto block h-[52px] w-[1.5px] bg-white/70" style={{ transform: `translateX(${-shift / k}px)` }} />
            </Inert>
          </div>
        </motion.div>
      </div>

      {/* The donation travels into the stock */}
      <div className="absolute" style={pin}>
        <motion.div className="absolute -left-[11px] -top-[13px]" style={{ opacity: dropOpacity, y: dropY }}>
          <DropGlyph size={22} color={brand.arterialGlow} />
        </motion.div>
        <motion.div className="absolute left-0" style={{ top: 34 * k, opacity: stock, y: stockY }}>
          <div style={{ transform: `translateX(-50%) scale(${k})`, transformOrigin: '50% 0' }}>
            <Inert className="w-[232px]" style={appSurface}>
              <div data-theme="light" data-role="hospital">
                <StockCounter progress={progress} />
              </div>
            </Inert>
          </div>
        </motion.div>
      </div>

      <PhoneMockup
        progress={progress}
        height={layout.phoneH}
        className="absolute top-1/2"
        style={{ right: '3%', translateY: '-50%', x: phoneX, opacity: phone }}
      />
    </div>
  );
}
