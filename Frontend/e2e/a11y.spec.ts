import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './support/fixtures';
import { open, savedSession } from './support/auth';
import { APP_PAGES, resolvePath } from './support/pages';
import { REPORT_DIR } from './support/env';

/**
 * axe-core on every main page of every role, light and dark. Fails on serious or critical violations.
 * Full results: reports/a11y/<user>-<page>-<scheme>.json, summary in reports/a11y/summary.json.
 */
const OUT = path.join(REPORT_DIR, 'a11y');
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

for (const scheme of ['light', 'dark'] as const) {
  for (const p of APP_PAGES) {
    test(`a11y ${scheme}: ${p.user} ${p.name}`, async ({ browser }) => {
      const { context, page } = await savedSession(browser, p.user, { colorScheme: scheme, reducedMotion: 'reduce' });
      await open(page, await resolvePath(p));
      if (p.action) await p.action(page);
      await page.waitForTimeout(400);

      const results = await new AxeBuilder({ page })
        .withTags(TAGS)
        // Leaflet's tile images are decorative map imagery from a third party.
        .exclude('.leaflet-tile-pane')
        .analyze();
      const blocking = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');

      fs.mkdirSync(OUT, { recursive: true });
      const brief = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.map((n) => ({ target: n.target.join(' '), summary: n.failureSummary?.split('\n').slice(0, 3).join(' | '), html: n.html.slice(0, 200) })),
      }));
      fs.writeFileSync(path.join(OUT, `${p.user}-${p.name}-${scheme}.json`), JSON.stringify(brief, null, 2));
      await context.close();

      const message = blocking.map((v) => `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}) e.g. ${v.nodes[0]?.target.join(' ')}`).join('\n');
      expect(blocking, message).toEqual([]);
    });
  }
}

test.afterAll(() => {
  if (!fs.existsSync(OUT)) return;
  const summary: Record<string, Array<{ id: string; impact: string | null | undefined; nodes: number }>> = {};
  for (const f of fs.readdirSync(OUT).filter((f) => f.endsWith('.json') && f !== 'summary.json')) {
    const v: Array<{ id: string; impact?: string | null; nodes: unknown[] }> = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
    summary[f.replace('.json', '')] = v.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length }));
  }
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
});
