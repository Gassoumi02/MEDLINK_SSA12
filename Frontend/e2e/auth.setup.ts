import fs from 'node:fs';
import { test as setup } from '@playwright/test';
import { AUTH_DIR, storageStateFor } from './support/env';
import { login } from './support/auth';

/** Signs each test login in once through the Keycloak page and saves the session for the a11y and visual specs. */
for (const user of ['admin', 'hospital', 'pharmacy', 'donor', 'newdonor']) {
  setup(`sign in as ${user}`, async ({ page }) => {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    await login(page, user);
    await page.context().storageState({ path: storageStateFor(user) });
  });
}
