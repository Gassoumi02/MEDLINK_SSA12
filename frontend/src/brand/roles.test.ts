import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { appAccent, rolePalette } from './roles';

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = ([r, g, b]: number[]) => 0.2126 * lin(r!) + 0.7152 * lin(g!) + 0.0722 * lin(b!);
const ratio = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** `--accent-tint` is the accent at 14 % over the surface. */
const tint = (accent: string, surface: string) => rgb(accent).map((c, i) => Math.round(c * 0.14 + rgb(surface)[i]! * 0.86));

const WHITE = rgb('#ffffff');
const surfaces = { light: ['#ffffff', '#f2f2f7'], dark: ['#1c1c1e', '#000000'] } as const;

describe('role accents', () => {
  for (const [role, modes] of Object.entries(appAccent)) {
    for (const mode of ['light', 'dark'] as const) {
      const t = modes[mode];
      it(`${role} ${mode}: white on the fill, ink on surfaces and on the tint pass AA; the accent is a visible graphic`, () => {
        expect(ratio(WHITE, rgb(t.fill))).toBeGreaterThanOrEqual(4.5);
        for (const s of surfaces[mode]) {
          expect(ratio(rgb(t.ink), rgb(s))).toBeGreaterThanOrEqual(4.5);
          expect(ratio(rgb(t.ink), tint(t.accent, s))).toBeGreaterThanOrEqual(4.5);
          expect(ratio(rgb(t.accent), rgb(s))).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }

  it('matches the [data-role] blocks of the stylesheet', () => {
    const text = readFileSync(resolve(process.cwd(), 'src/styles/index.css'), 'utf8').toLowerCase();
    for (const role of ['hospital', 'pharmacy', 'admin'] as const) {
      const block = text.slice(text.indexOf(`[data-role='${role}'] {`)).split('}')[0]!;
      const { light, dark } = appAccent[role];
      expect(block).toContain(`--accent-l: ${light.accent}`);
      expect(block).toContain(`--accent-fill-l: ${light.fill}`);
      expect(block).toContain(`--accent-ink-l: ${light.ink}`);
      expect(block).toContain(`--accent-d: ${dark.accent}`);
      expect(block).toContain(`--accent-fill-d: ${dark.fill}`);
      expect(block).toContain(`--accent-ink-d: ${dark.ink}`);
    }
  });

  it('keeps on-hero text readable on every sign-up palette', () => {
    for (const p of Object.values(rolePalette)) {
      expect(ratio(rgb('#fff4f6'), rgb(p.hero2))).toBeGreaterThanOrEqual(7);
      expect(ratio(WHITE, rgb(p.fill))).toBeGreaterThanOrEqual(4.5);
      // Secondary text on hero is #fff4f6 at 74 % opacity.
      const secondary = rgb('#fff4f6').map((c, i) => Math.round(c * 0.74 + rgb(p.hero2)[i]! * 0.26));
      expect(ratio(secondary, rgb(p.hero2))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
