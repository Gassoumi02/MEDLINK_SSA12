import fs from 'node:fs';
import path from 'node:path';
import type { Page } from '@playwright/test';
import { REPORT_DIR } from './env';

/**
 * Console errors/warnings, page errors, failed requests and HTTP >= 400 answers, for every page of every spec.
 * One JSON line per event in reports/console-network.jsonl (the file is appended; delete it to start clean).
 */
const FILE = path.join(REPORT_DIR, 'console-network.jsonl');
let currentTest = 'unknown';

export function setCurrentTest(title: string) {
  currentTest = title;
}

function write(entry: Record<string, unknown>) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.appendFileSync(FILE, JSON.stringify({ at: new Date().toISOString(), test: currentTest, ...entry }) + '\n');
}

/** Expected answers that are part of a scenario (e.g. the 404 that sends a new donor to onboarding). */
const expectedStatus = (url: string, status: number) =>
  (status === 404 && /\/api\/users\/me$/.test(url)) || (status === 404 && /\/api\/matching\/[^/]+\/donors$/.test(url));

export function attachCollectors(page: Page, who: string) {
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') {
      write({ who, kind: `console.${msg.type()}`, text: msg.text().slice(0, 600), url: page.url(), location: msg.location()?.url });
    }
  });
  page.on('pageerror', (err) => write({ who, kind: 'pageerror', text: String(err).slice(0, 600), url: page.url() }));
  page.on('requestfailed', (req) => {
    const failure = req.failure()?.errorText ?? '';
    // Navigations away abort in-flight requests: that is noise, not a bug.
    if (failure.includes('ERR_ABORTED')) return;
    write({ who, kind: 'requestfailed', method: req.method(), request: req.url(), text: failure, url: page.url() });
  });
  page.on('response', (res) => {
    const status = res.status();
    if (status >= 400 && !expectedStatus(res.url(), status)) {
      write({ who, kind: 'http', status, method: res.request().method(), request: res.url(), url: page.url() });
    }
  });
}
