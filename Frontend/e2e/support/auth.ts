import { expect, type Browser, type BrowserContextOptions, type Page } from '@playwright/test';
import { APP_URL, KEYCLOAK_URL, storageStateFor } from './env';
import { attachCollectors } from './collect';

const onKeycloak = (u: URL) => u.origin === new URL(KEYCLOAK_URL).origin;
const backInApp = (u: URL) => u.origin === new URL(APP_URL).origin && !/[#&]state=/.test(u.hash);

/** The welcome page's top-bar "Sign in" (signed-out visitors land on the welcome page, not on Keycloak). */
const welcomeSignIn = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Sign in' });

/**
 * Signs in through the real Keycloak login page. `path` is the deep link opened first: the app shows the
 * welcome page there (check-sso), its Sign in goes to Keycloak and comes back to the same path.
 */
export async function login(page: Page, username: string, password = username, path = '/') {
  await page.goto(path, { waitUntil: 'commit' });
  await expect(welcomeSignIn(page)).toBeVisible({ timeout: 30_000 });
  await welcomeSignIn(page).click();
  await page.waitForURL(onKeycloak, { waitUntil: 'commit' });
  await page.locator('#username').fill(username);
  await page.locator('#password').fill(password);
  await page.locator('#kc-login').click();
  await page.waitForURL(backInApp, { timeout: 30_000, waitUntil: 'commit' });
  await expect(page.getByRole('status', { name: 'Signing in' })).toHaveCount(0, { timeout: 20_000 });
}

type SessionOptions = BrowserContextOptions & { path?: string; tag?: string };

/** A new, isolated browser context signed in as `username` through the login page. */
export async function newSession(browser: Browser, username: string, password = username, opts: SessionOptions = {}) {
  const { path = '/', tag, ...ctxOpts } = opts;
  const context = await browser.newContext({ baseURL: APP_URL, ...ctxOpts });
  const page = await context.newPage();
  attachCollectors(page, tag ?? username);
  await login(page, username, password, path);
  return { context, page };
}

/** A context that reuses the Keycloak session saved by auth.setup.ts. */
export async function savedSession(browser: Browser, username: string, opts: BrowserContextOptions & { tag?: string } = {}) {
  const { tag, ...ctxOpts } = opts;
  const context = await browser.newContext({ baseURL: APP_URL, storageState: storageStateFor(username), ...ctxOpts });
  const page = await context.newPage();
  attachCollectors(page, tag ?? username);
  return { context, page };
}

/** Waits until sign-in is done, the network is quiet and no loading skeleton is on screen. */
export async function settle(page: Page) {
  await expect(page.getByRole('status', { name: 'Signing in' })).toHaveCount(0, { timeout: 20_000 });
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await expect(page.locator('[role="status"][aria-label^="Loading"]')).toHaveCount(0, { timeout: 20_000 });
}

/** Opens an app path (the saved SSO session silently signs in) and waits for it to settle. */
export async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: 'commit' });
  await page.waitForURL(backInApp, { timeout: 30_000, waitUntil: 'commit' });
  await settle(page);
}

/** Sign out from the user menu (sidebar on desktop, account sheet on phone and tablet). */
export async function signOut(page: Page) {
  const wide = (page.viewportSize()?.width ?? 1440) >= 1024;
  if (wide) {
    await page.locator('aside button[aria-haspopup="dialog"]').click();
    await page.getByRole('dialog', { name: 'Account' }).getByRole('button', { name: 'Sign out' }).click();
  } else {
    await page.getByRole('button', { name: 'Account and appearance' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  }
  // Keycloak logs out, then sends the visitor back to the app's welcome page.
  await expect(welcomeSignIn(page)).toBeVisible({ timeout: 30_000 });
}
