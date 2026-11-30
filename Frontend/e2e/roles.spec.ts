import { test, expect } from './support/fixtures';
import { login, newSession, savedSession, settle, signOut } from './support/auth';
import { APP_URL, HOME, KEYCLOAK_URL, ROLES } from './support/env';

/** What each role sees first. */
const HOME_HEADING: Record<(typeof ROLES)[number], RegExp> = {
  admin: /^Users$/,
  hospital: /^Today$/,
  pharmacy: /^Stock$/,
  donor: /^Good (morning|afternoon|evening), Amira$/,
};

test.describe('role homes', () => {
  for (const role of ROLES) {
    test(`${role} signs in and lands on ${HOME[role]}`, async ({ browser }) => {
      const { context, page } = await newSession(browser, role);
      await expect(page).toHaveURL(`${APP_URL}${HOME[role]}`);
      await settle(page);
      await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING[role] })).toBeVisible();
      await expect(page).toHaveTitle(/MediLink/);
      await context.close();
    });
  }

  test('a donor without a profile lands on onboarding', async ({ browser }) => {
    const { context, page } = await newSession(browser, 'newdonor');
    await expect(page).toHaveURL(`${APP_URL}/donor`);
    await expect(page.getByRole('heading', { name: 'Welcome to MediLink' })).toBeVisible();
    await expect(page).toHaveTitle('Welcome · MediLink');
    await context.close();
  });
});

test.describe('guards', () => {
  test('a donor visiting /hospital is sent back to /donor', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'donor');
    await page.goto('/hospital');
    await expect(page).toHaveURL(`${APP_URL}/donor`);
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: HOME_HEADING.donor })).toBeVisible();
    await page.goto('/admin/platform');
    await expect(page).toHaveURL(`${APP_URL}/donor`);
    await context.close();
  });

  test('a hospital visiting /admin is sent back to /hospital', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'hospital');
    await page.goto('/admin');
    await expect(page).toHaveURL(`${APP_URL}/hospital`);
    await context.close();
  });

  test('an unknown path shows the not-found page with a way home', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'pharmacy');
    await page.goto('/no-such-page');
    await expect(page.getByText('This page doesn’t exist')).toBeVisible();
    await page.getByRole('link', { name: 'Go to my home' }).click();
    await expect(page).toHaveURL(`${APP_URL}/pharmacy`);
    await context.close();
  });
});

test.describe('session', () => {
  test('sign out ends the session: the app asks for the password again', async ({ browser }) => {
    const { context, page } = await newSession(browser, 'hospital');
    await settle(page);
    await signOut(page); // lands on the welcome page
    // Coming back to the app must not silently sign in again: the welcome page shows, not the dashboard.
    await page.goto('/hospital');
    await expect(page.getByRole('banner').getByRole('button', { name: 'Sign in' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Today' })).toHaveCount(0);
    // Its Sign in asks for the password again.
    await page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((u) => u.origin === new URL(KEYCLOAK_URL).origin);
    await expect(page.locator('#username')).toBeVisible();
    await context.close();
  });

  test('sign out works on a phone (account sheet)', async ({ browser }) => {
    const { context, page } = await newSession(browser, 'donor', 'donor', { viewport: { width: 390, height: 844 } });
    await settle(page);
    await signOut(page); // asserts the welcome page's Sign in is back
    await expect(page.getByRole('heading', { level: 1, name: /give blood where it counts/i })).toBeVisible();
    await context.close();
  });

  test('a deep link survives the login redirect', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: APP_URL });
    const page = await context.newPage();
    await login(page, 'hospital', 'hospital', '/hospital/stock');
    await expect(page).toHaveURL(`${APP_URL}/hospital/stock`);
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Stock' })).toBeVisible();
    await context.close();
  });

  test('a deep link to a need detail survives the login redirect', async ({ browser }) => {
    const context = await browser.newContext({ baseURL: APP_URL });
    const page = await context.newPage();
    await login(page, 'hospital', 'hospital', '/hospital/needs/demo-o-neg-charles-nicolle');
    await expect(page).toHaveURL(`${APP_URL}/hospital/needs/demo-o-neg-charles-nicolle`);
    await settle(page);
    await expect(page.getByRole('heading', { level: 1, name: /units of O−/ })).toBeVisible();
    await context.close();
  });
});
