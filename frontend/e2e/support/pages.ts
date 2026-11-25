import type { Page } from '@playwright/test';
import { gatewayAs } from './keycloak';
import { DEMO_NEED } from './env';

export interface AppPage {
  /** Saved session to use (auth.setup.ts). */
  user: 'admin' | 'hospital' | 'pharmacy' | 'donor' | 'newdonor';
  name: string;
  path: string | (() => Promise<string>);
  /** Optional interaction after load, e.g. opening a sheet. */
  action?: (page: Page) => Promise<void>;
}

/** First alert of the demo donor (Amira, user 5), so the alert detail page has real data. */
async function donorAlertPath(): Promise<string> {
  const api = await gatewayAs('donor');
  try {
    const alerts: Array<{ id: string }> = await (await api.get('/api/matching/donor/5/alerts')).json();
    return alerts[0] ? `/donor/alerts/${encodeURIComponent(alerts[0].id)}` : '/donor/alerts/none';
  } finally {
    await api.dispose();
  }
}

/** Every main page of every role. */
export const APP_PAGES: AppPage[] = [
  { user: 'newdonor', name: 'onboarding', path: '/donor' },
  { user: 'donor', name: 'home', path: '/donor' },
  { user: 'donor', name: 'alerts', path: '/donor/alerts' },
  { user: 'donor', name: 'alert-detail', path: donorAlertPath },
  { user: 'donor', name: 'appointments', path: '/donor/appointments' },
  { user: 'donor', name: 'profile', path: '/donor/profile' },
  { user: 'hospital', name: 'dashboard', path: '/hospital' },
  { user: 'hospital', name: 'needs', path: '/hospital/needs' },
  {
    user: 'hospital',
    name: 'new-need-sheet',
    path: '/hospital/needs',
    action: async (page) => {
      await page.getByRole('button', { name: 'New need' }).first().click();
      await page.getByRole('dialog', { name: 'New need' }).waitFor();
      await page.waitForTimeout(500);
    },
  },
  { user: 'hospital', name: 'need-detail', path: `/hospital/needs/${DEMO_NEED}` },
  { user: 'hospital', name: 'appointments', path: '/hospital/appointments' },
  { user: 'hospital', name: 'stock', path: '/hospital/stock' },
  { user: 'pharmacy', name: 'stock', path: '/pharmacy' },
  { user: 'pharmacy', name: 'surplus', path: '/pharmacy/surplus' },
  { user: 'pharmacy', name: 'market', path: '/pharmacy/market' },
  { user: 'pharmacy', name: 'needs', path: '/pharmacy/needs' },
  { user: 'admin', name: 'users', path: '/admin' },
  { user: 'admin', name: 'platform', path: '/admin/platform' },
  { user: 'donor', name: 'not-found', path: '/no-such-page' },
];

export const resolvePath = async (p: AppPage) => (typeof p.path === 'function' ? p.path() : p.path);
