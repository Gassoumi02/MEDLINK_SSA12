import { execSync } from 'node:child_process';
import { request } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { newSession, settle } from './support/auth';
import { createQaDonor, gatewayAs } from './support/keycloak';
import { tunisDate } from './support/env';

/**
 * Resilience: Matching is down → booking is refused with a friendly toast.
 * STOPS A CONTAINER. Run it through e2e/run-resilience.sh, which sets the commands below.
 * Defaults work from Windows (Git Bash / PowerShell) with Docker inside WSL.
 */
const COMPOSE =
  'wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- docker compose -f docker-compose.yml -f docker-compose.local.yml';
const STOP_CMD = process.env.RESILIENCE_STOP_CMD ?? `${COMPOSE} stop -t 2 matching-service`;
const START_CMD = process.env.RESILIENCE_START_CMD ?? `${COMPOSE} start matching-service`;
const MATCHING_HEALTH = process.env.RESILIENCE_MATCHING_HEALTH ?? 'http://localhost:8086/actuator/health';

const run = (cmd: string) => execSync(cmd, { stdio: 'pipe', timeout: 120_000, env: { ...process.env, MSYS_NO_PATHCONV: '1' } }).toString();

async function waitFor(check: () => Promise<boolean>, timeoutMs: number, what: string) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await check().catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`timeout waiting for ${what}`);
}

test.describe.configure({ mode: 'serial' });

let stopped = false;

test.afterAll(async () => {
  if (!stopped) return;
  // Always bring Matching back, even when the test failed.
  run(START_CMD);
  const api = await request.newContext();
  await waitFor(async () => (await (await api.get(MATCHING_HEALTH)).text()).includes('UP'), 180_000, 'matching-service health UP');
  const donor = await gatewayAs('donor');
  await waitFor(async () => (await donor.get('/api/matching/donor/5/alerts')).status() === 200, 180_000, 'gateway routing to matching-service');
  await donor.dispose();
  await api.dispose();
});

test('@resilience matching down: booking is refused with a friendly toast', async ({ browser }) => {
  const tomorrow = tunisDate(1);

  // Setup through the API: a fresh O- donor near Tunis, and a need that alerts them.
  const qa = await createQaDonor('qa-resil');
  const donorApi = await gatewayAs(qa.username, qa.password);
  const created = await donorApi.post('/api/users', {
    data: { firstName: qa.firstName, lastName: qa.lastName, email: qa.email, role: 'DONOR', bloodGroup: 'O-', latitude: 36.8, longitude: 10.18, city: 'Tunis' },
  });
  expect(created.status(), await created.text()).toBe(201);
  const hospital = await gatewayAs('hospital');
  const need = await (await hospital.post('/api/requests', { data: { siteId: 2, bloodGroup: 'O-', quantity: 1, urgency: 'HIGH', notes: 'QA resilience' } })).json();
  const match = await (await hospital.post(`/api/matching/${need.id}`)).json();
  expect(match.donors.map((d: { firstName: string; lastName: string }) => `${d.firstName} ${d.lastName}`)).toContain(qa.fullName);
  await hospital.dispose();
  await donorApi.dispose();

  // The donor opens the alert and gets to the confirm sheet while everything is up.
  const { context, page } = await newSession(browser, qa.username, qa.password, { path: '/donor', tag: 'qa-resil' });
  await settle(page);
  await page.getByTestId('alert-row').first().click();
  await settle(page);
  await page.locator(`[data-day="${tomorrow}"]`).click();
  await settle(page);
  const free = page.getByTestId('slot-fieldset').locator('button[role="radio"]:not([disabled])').first();
  const time = ((await free.getAttribute('aria-label')) ?? '').split(',')[0]!;
  await free.click();
  await page.getByRole('button', { name: `Book ${time}, tomorrow` }).click();
  const sheet = page.getByRole('dialog', { name: 'Confirm your slot' });
  await expect(sheet).toBeVisible();

  // Matching goes down.
  run(STOP_CMD);
  stopped = true;
  const api = await request.newContext();
  await waitFor(async () => !(await (await api.get(MATCHING_HEALTH, { timeout: 3_000 })).text()).includes('UP'), 60_000, 'matching-service down');
  await api.dispose();

  await sheet.getByRole('button', { name: 'Book this slot' }).click();
  const toast = page.getByRole('alert').filter({ hasText: /matching service unavailable/i });
  await expect(toast).toBeVisible({ timeout: 20_000 });
  await expect(toast).toContainText('Booking refused: matching service unavailable, please try again later');
  await expect(page.getByTestId('booking-success')).toHaveCount(0);
  // The sheet stays open so the donor can try again; no raw error or stack trace on screen.
  await expect(sheet).toBeVisible();
  await expect(page.getByText(/Exception|stack|500 Internal/)).toHaveCount(0);
  await context.close();
});
