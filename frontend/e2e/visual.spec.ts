import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { open, savedSession } from './support/auth';
import { APP_PAGES, resolvePath } from './support/pages';
import { SCREENSHOT_DIR } from './support/env';

/**
 * Full-page screenshots of every page of every role, desktop 1440x900 and phone 390x844, light and dark,
 * into C:\Users\MSI\medlink-frontend\screenshots\qa\<user>-<page>-<viewport>-<scheme>.png.
 * These are for human review (no pixel baseline): the spec fails only if a page can't render.
 */
const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;

async function waitForMapTiles(page: Page) {
  if ((await page.locator('.leaflet-container').count()) === 0) return;
  await page
    .waitForFunction(() => {
      const tiles = [...document.querySelectorAll<HTMLImageElement>('.leaflet-tile')];
      return tiles.length > 0 && tiles.every((t) => t.complete);
    }, undefined, { timeout: 10_000 })
    .catch(() => {});
}

const users = [...new Set(APP_PAGES.map((p) => p.user))];

for (const [vpName, viewport] of Object.entries(VIEWPORTS)) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const user of users) {
      test(`screens ${user} ${vpName} ${scheme}`, async ({ browser }) => {
        test.setTimeout(180_000);
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        const { context, page } = await savedSession(browser, user, { viewport, colorScheme: scheme, deviceScaleFactor: 1 });
        for (const p of APP_PAGES.filter((x) => x.user === user)) {
          await test.step(p.name, async () => {
            await open(page, await resolvePath(p));
            if (p.action) await p.action(page);
            await waitForMapTiles(page);
            await page.waitForTimeout(900); // let the entrance animations finish
            const file = path.join(SCREENSHOT_DIR, `${user}-${p.name}-${vpName}-${scheme}.png`);
            await page.screenshot({ path: file, fullPage: true });
            // A horizontal scrollbar is a layout bug at any width.
            const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
            expect.soft(overflow, `${path.basename(file)}: page scrolls horizontally by ${overflow}px`).toBeLessThanOrEqual(0);
          });
        }
        await context.close();
      });
    }
  }
}
