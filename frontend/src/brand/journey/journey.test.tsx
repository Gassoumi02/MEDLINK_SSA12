import { act, screen, within } from '@testing-library/react';
import { motionValue } from 'framer-motion';
import { describe, expect, it } from 'vitest';
import { renderUi } from '@/test/render';
import { brand } from '@/brand/tokens';
import { JourneyStory, DIM } from './JourneyStory';
import { StockCounter } from './JourneyStage';
import { CHARLES_NICOLLE, NEAREST_THREE, AMIRA, distanceKm } from './geo';
import { STEPS, cameraAt, finalScreen, layoutFor, sceneAt, stageAt, stockAt } from './timeline';

const CAPTIONS = [
  '08:12. Charles Nicolle runs short of O−.',
  'The hospital posts a need in one tap.',
  'The nearest compatible donors get an alert.',
  'Amira books 10:00, 1.8 km away.',
  'Recorded the moment it is given. The stock updates itself.',
];

describe('stageAt', () => {
  it('maps progress to the five stages of the spec table', () => {
    const cases: [number, number][] = [
      [0, 0], [0.1, 0], [0.149, 0],
      [0.15, 1], [0.25, 1], [0.349, 1],
      [0.35, 2], [0.5, 2], [0.599, 2],
      [0.6, 3], [0.7, 3], [0.799, 3],
      [0.8, 4], [0.95, 4], [1, 4],
    ];
    for (const [p, stage] of cases) expect(stageAt(p), `progress ${p}`).toBe(stage);
  });

  it('clamps progress outside 0–1', () => {
    expect(stageAt(-0.3)).toBe(0);
    expect(stageAt(1.4)).toBe(4);
  });

  it('runs each animation inside its own stage', () => {
    expect(sceneAt(0).zoom).toBe(0);
    expect(sceneAt(0.15).zoom).toBe(1);
    expect(sceneAt(0.075).tilt).toBeCloseTo(35, 0); // tilted back mid-zoom…
    expect(sceneAt(0.2).tilt).toBeCloseTo(0, 5); // …and flat once the zoom is over
    expect(sceneAt(0.34).card).toBe(1);
    expect(sceneAt(0.34).lit).toEqual([0, 0, 0]);
    expect(sceneAt(0.59).lit).toEqual([1, 1, 1]);
    expect(sceneAt(0.59).phone).toBe(1);
    expect(sceneAt(0.6).route).toBe(0);
    expect(sceneAt(0.79).route).toBe(1);
    expect(sceneAt(0.79).stock).toBe(0);
    expect(sceneAt(1).stock).toBe(1);
  });

  it('lights the donors nearest first', () => {
    const lit = sceneAt(0.43).lit;
    expect(lit[0]).toBeGreaterThan(lit[1]!);
    expect(lit[1]).toBeGreaterThanOrEqual(lit[2]!);
    const d = NEAREST_THREE.map((p) => distanceKm(p, CHARLES_NICOLLE));
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(distanceKm(AMIRA, CHARLES_NICOLLE)).toBeGreaterThan(1.5);
    expect(distanceKm(AMIRA, CHARLES_NICOLLE)).toBeLessThan(2.1);
  });

  it('lands the camera with Charles Nicolle where the overlays pin to it', () => {
    for (const [w, h] of [[806, 900], [390, 472]] as const) {
      const l = layoutFor(w, h);
      const [x, y] = finalScreen(CHARLES_NICOLLE, l);
      expect(x).toBeCloseTo(l.hx, 3);
      expect(y).toBeCloseTo(l.hy, 3);
      expect(cameraAt(0, l).s).toBeLessThan(cameraAt(1, l).s);
    }
  });

  it('counts the stock 2 → 3 once the donation is recorded', () => {
    expect(stockAt(0)).toBe(2);
    expect(stockAt(0.85)).toBe(2);
    expect(stockAt(1)).toBe(3);
  });
});

describe('JourneyStory', () => {
  it('renders the five captions in order with the exact copy, under one h2', () => {
    renderUi(<JourneyStory reducedMotion={false} />);
    expect(screen.getByRole('heading', { level: 2, name: 'The journey of one bag' })).toBeInTheDocument();
    const h3 = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(h3).toEqual(CAPTIONS);
    expect(STEPS.map((s) => s.caption)).toEqual(CAPTIONS);
    // Each caption has its supporting paragraph.
    for (const s of STEPS) expect(screen.getByText(s.detail).tagName).toBe('P');
  });

  it('keeps the stage out of the accessibility tree and the tab order', () => {
    const { container } = renderUi(<JourneyStory reducedMotion={false} />);
    const stage = container.querySelector('[data-testid="journey-scroller"] [aria-hidden="true"]');
    expect(stage).not.toBeNull();
    // The real app components inside the mockups are inert: nothing focusable leaks out.
    for (const el of container.querySelectorAll('button, a[href]')) expect(el.closest('[inert]')).not.toBeNull();
  });

  it('renders five still frames with their captions under reduced motion', () => {
    renderUi(<JourneyStory reducedMotion />);
    const frames = screen.getAllByTestId('journey-frame');
    expect(frames).toHaveLength(5);
    frames.forEach((f, i) => expect(within(f).getByRole('heading', { level: 3 })).toHaveTextContent(CAPTIONS[i]!));
    expect(screen.queryByTestId('journey-scroller')).toBeNull();
    // The last frame shows the stock after the donation, the first one before it.
    expect(within(frames[4]!).getByTestId('journey-stock-count')).toHaveTextContent('3');
    expect(within(frames[0]!).getByTestId('journey-stock-count')).toHaveTextContent('2');
  });
});

describe('StockCounter', () => {
  it('shows 2 at the start of the story and 3 at the end', () => {
    const progress = motionValue(0);
    renderUi(<StockCounter progress={progress} />);
    expect(screen.getByTestId('journey-stock-count')).toHaveTextContent('2');
    act(() => progress.set(1));
    expect(screen.getByTestId('journey-stock-count')).toHaveTextContent('3');
    act(() => progress.set(0.5));
    expect(screen.getByTestId('journey-stock-count')).toHaveTextContent('2');
  });
});

describe('contrast on plum', () => {
  const lum = (r: number, g: number, b: number) => {
    const c = [r, g, b].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  };
  const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  const over = (fg: [number, number, number], a: number, bg: [number, number, number]) => fg.map((v, i) => v * a + bg[i]! * (1 - a)) as [number, number, number];
  const ratio = (a: [number, number, number], b: [number, number, number]) => {
    const [l1, l2] = [lum(...a), lum(...b)].sort((x, y) => y - x);
    return (l1! + 0.05) / (l2! + 0.05);
  };

  it('keeps dimmed captions at AA on Venous-2, the lightest plum behind them', () => {
    const bg = hex(brand.venous2);
    expect(ratio(over(hex(brand.onPlum), DIM, bg), bg)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(over([255, 240, 243], 0.86 * DIM, bg), bg)).toBeGreaterThanOrEqual(4.5);
  });
});
