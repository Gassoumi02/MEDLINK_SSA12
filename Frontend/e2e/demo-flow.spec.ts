import type { BrowserContext, Page } from '@playwright/test';
import { test, expect } from './support/fixtures';
import { newSession, settle } from './support/auth';
import { bloodUnits, createQaDonor, gatewayAs, type QaUser } from './support/keycloak';
import { HOSPITAL_SITE, tunisDate } from './support/env';

/**
 * The README demo scenario through the UI, with a brand-new donor each run:
 * need → matching → alert → booking → completed donation → stock → eligibility.
 */
test.describe.configure({ mode: 'serial' });

const QUANTITY = 2;
const TUNIS = { latitude: 36.8, longitude: 10.18 };

/** The O- tile of the Stock page ("O-: 4 units"). */
async function stockTile(page: Page, group: string): Promise<number> {
  const tile = page.locator(`[data-testid="blood-tile"][aria-label^="${group}:"]`);
  await expect(tile).toHaveCount(1);
  const label = (await tile.getAttribute('aria-label')) ?? '';
  return Number(/:\s*(\d+)/.exec(label)?.[1] ?? NaN);
}

test('demo scenario: need → alert → booking → donation → stock → eligibility', async ({ browser }) => {
  test.setTimeout(300_000);
  const tomorrow = tunisDate(1);
  let donor!: QaUser;
  let donorCtx!: BrowserContext;
  let donorPage!: Page;
  let hospitalCtx!: BrowserContext;
  let hospitalPage!: Page;
  let requestId = '';

  await test.step('1. Keycloak admin API creates a fresh donor', async () => {
    donor = await createQaDonor('qa-donor');
    test.info().annotations.push({ type: 'donor', description: `${donor.username} (${donor.fullName})` });
  });

  await test.step('2. new donor signs in and onboards: O-, near Tunis', async () => {
    ({ context: donorCtx, page: donorPage } = await newSession(browser, donor.username, donor.password, {
      path: '/donor',
      tag: 'qa-donor',
      geolocation: TUNIS,
      permissions: ['geolocation'],
    }));
    const p = donorPage;
    await expect(p.getByRole('heading', { name: 'Welcome to MediLink' })).toBeVisible();
    await expect(p.getByLabel('First name')).toHaveValue(donor.firstName);
    await expect(p.getByLabel('Last name')).toHaveValue(donor.lastName);
    await expect(p.getByLabel('Email')).toHaveValue(donor.email);
    await p.getByRole('button', { name: 'Continue' }).click();

    await expect(p.getByRole('heading', { name: 'What’s your blood type?' })).toBeVisible();
    await p.getByRole('radio', { name: 'O-', exact: true }).click();
    await expect(p.getByRole('radio', { name: 'O-', exact: true })).toHaveAttribute('aria-checked', 'true');
    await p.getByRole('button', { name: 'Continue' }).click();

    await expect(p.getByRole('heading', { name: 'Where do you live?' })).toBeVisible();
    await p.getByRole('button', { name: 'Use my location' }).click();
    await p.getByLabel('City (optional)').fill('Tunis');
    // Step 4: review everything before the profile is created.
    await p.getByRole('button', { name: 'Continue' }).click();
    await expect(p.getByRole('heading', { name: 'Check your details' })).toBeVisible();
    await p.getByRole('button', { name: 'Create my profile' }).click();

    // Success screen, then home.
    await expect(p.getByText(/You’re on the donor list/)).toBeVisible();
    await p.getByRole('button', { name: 'Go to my home' }).click();
    await expect(p.getByRole('heading', { level: 1, name: new RegExp(`, ${donor.firstName}$`) })).toBeVisible();
    await expect(p.getByTestId('eligibility-card')).toHaveAttribute('data-eligible', 'true');

    // Cross-check: the profile saved the browser position.
    const api = await gatewayAs(donor.username, donor.password);
    const me = await (await api.get('/api/users/me')).json();
    await api.dispose();
    expect(me.role).toBe('DONOR');
    expect(me.bloodGroup).toBe('O-');
    expect(me.latitude).toBeCloseTo(TUNIS.latitude, 2);
    expect(me.longitude).toBeCloseTo(TUNIS.longitude, 2);
  });

  await test.step('3. hospital publishes an O- CRITICAL need and finds donors', async () => {
    ({ context: hospitalCtx, page: hospitalPage } = await newSession(browser, 'hospital', 'hospital', { path: '/hospital/needs', tag: 'hospital' }));
    const p = hospitalPage;
    await settle(p);
    await p.getByRole('button', { name: 'New need' }).first().click();
    const sheet = p.getByRole('dialog', { name: 'New need' });
    await expect(sheet).toBeVisible();
    await sheet.getByRole('radio', { name: 'O-', exact: true }).click();
    await sheet.getByRole('tab', { name: 'Critical' }).click();
    await sheet.getByLabel('Notes (optional)').fill(`QA e2e need for ${donor.username}`);
    await sheet.getByRole('button', { name: 'Publish need' }).click();

    await p.waitForURL(/\/hospital\/needs\/[^/]+$/);
    requestId = decodeURIComponent(p.url().split('/').pop()!);
    await expect(p.getByText('Need published')).toBeVisible();
    await expect(p.getByRole('heading', { level: 1, name: /units of O−/ })).toBeVisible();
    await expect(p.getByText('Critical', { exact: true }).first()).toBeVisible();

    await p.getByRole('button', { name: 'Find donors', exact: true }).click();
    await expect(p.getByText(/\d+ alerts? sent|Ranking updated/).first()).toBeVisible();
    const ranked = p.getByTestId('ranked-donor');
    await expect(ranked.filter({ hasText: donor.fullName })).toHaveCount(1);
    // Map: the hospital pin plus at least one donor pin.
    await expect(p.locator('.leaflet-marker-icon')).not.toHaveCount(0);
    await expect.poll(() => p.locator('.leaflet-marker-icon').count(), { timeout: 15_000 }).toBeGreaterThanOrEqual(2);
    await expect(p.locator('.leaflet-marker-icon[title="Hôpital Charles Nicolle"]')).toHaveCount(1);
    await expect(p.locator(`.leaflet-marker-icon[title$="${donor.fullName}"]`)).toHaveCount(1);
  });

  await test.step('4. donor sees the alert, books tomorrow, finds it in My appointments', async () => {
    const p = donorPage;
    await p.goto('/donor');
    await settle(p);
    const alert = p.getByTestId('alert-row').filter({ hasText: 'Hôpital Charles Nicolle' });
    await expect(alert.first()).toBeVisible();
    await expect(alert.first().getByRole('link')).toHaveAttribute('aria-label', /^Unread\. Hôpital Charles Nicolle needs O-, critical urgency/);
    await alert.first().click();
    await p.waitForURL(/\/donor\/alerts\/.+/);
    await settle(p);
    await expect(p.getByRole('heading', { level: 1, name: 'Hôpital Charles Nicolle' })).toBeVisible();

    await p.locator(`[data-day="${tomorrow}"]`).click();
    await expect(p.locator(`[data-day="${tomorrow}"]`)).toHaveAttribute('aria-checked', 'true');
    await settle(p);
    const free = p.getByTestId('slot-fieldset').locator('button[role="radio"]:not([disabled])').first();
    await expect(free).toBeVisible();
    const time = ((await free.getAttribute('aria-label')) ?? '').split(',')[0]!;
    await free.click();
    await p.getByRole('button', { name: `Book ${time}, tomorrow` }).click();

    const sheet = p.getByRole('dialog', { name: 'Confirm your slot' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Hôpital Charles Nicolle');
    await sheet.getByRole('button', { name: 'Book this slot' }).click();
    await expect(p.getByTestId('booking-success')).toBeVisible();
    await expect(p.getByText(`Booked for tomorrow at ${time}`)).toBeVisible();

    await p.waitForURL(/\/donor\/appointments$/, { timeout: 10_000 });
    await settle(p);
    const row = p.getByTestId('appointment-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Hôpital Charles Nicolle');
    await expect(row).toContainText(time);
    await expect(row).toContainText(/booked/i);
    test.info().annotations.push({ type: 'booking', description: `${tomorrow} ${time}, need ${requestId}` });
  });

  await test.step('5. hospital completes it with "record donation" and the O- stock goes up', async () => {
    const p = hospitalPage;
    await p.goto('/hospital/stock');
    await settle(p);
    const before = await stockTile(p, 'O-');
    expect(before).toBe(await bloodUnits(HOSPITAL_SITE, 'O-'));

    await p.goto('/hospital/appointments');
    await settle(p);
    await p.locator(`[data-day="${tomorrow}"]`).click();
    await settle(p);
    const row = p.getByTestId('site-appointment').filter({ hasText: donor.fullName });
    await expect(row).toHaveCount(1);
    await row.getByRole('button', { name: 'Complete' }).click();

    const sheet = p.getByRole('dialog', { name: 'Complete appointment' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('switch', { name: 'Record donation' })).toHaveAttribute('aria-checked', 'true');
    for (let q = 1; q < QUANTITY; q++) await sheet.getByRole('button', { name: 'Increase Quantity' }).click();
    await sheet.getByRole('button', { name: 'Complete and record donation' }).click();

    const outcome = p.getByTestId('donation-outcome');
    await expect(outcome).toHaveAttribute('data-recorded', 'true');
    await expect(outcome).toContainText('Donation recorded · stock updated');
    await expect(outcome).toContainText(`${QUANTITY} units of O−`);
    await p.getByRole('button', { name: 'Done' }).click();
    await expect(row).toContainText(/completed/i);

    await p.goto('/hospital/stock');
    await settle(p);
    await expect.poll(() => stockTile(p, 'O-')).toBe(before + QUANTITY);
  });

  await test.step('6. donor is no longer eligible and booking is paused', async () => {
    const p = donorPage;
    await p.goto('/donor');
    await settle(p);
    const card = p.getByTestId('eligibility-card');
    await expect(card).toHaveAttribute('data-eligible', 'false');
    await expect(card).toContainText(/Next donation from \d{1,2} \w+/);
    await expect(card).toContainText(/days? left/);

    await p.getByTestId('alert-row').first().click();
    await settle(p);
    await expect(p.getByText(/You can donate again from \d{1,2} \w+/)).toBeVisible();
    await expect(p.getByRole('button', { name: 'Booking paused' })).toBeDisabled();
    // Late in the day "today" has no slot left, so look at tomorrow's grid: it is shown but disabled.
    await p.locator(`[data-day="${tomorrow}"]`).click();
    await settle(p);
    await expect(p.getByTestId('slot-fieldset')).toHaveAttribute('disabled', '');
    await expect(p.getByTestId('slot-fieldset').getByRole('radio').first()).toBeDisabled();
    await expect(p.getByRole('button', { name: 'Booking paused' })).toBeDisabled();
  });

  await donorCtx?.close();
  await hospitalCtx?.close();
});
