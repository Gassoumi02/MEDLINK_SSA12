import { test, expect } from './support/fixtures';
import { open, savedSession } from './support/auth';
import { createQaDonor, gatewayAs } from './support/keycloak';

test.describe('pharmacy', () => {
  test('declares a medicine surplus and finds it in the market', async ({ browser }) => {
    const medicine = `QA Ibuprofen 400mg ${Date.now()}`;
    const { context, page } = await savedSession(browser, 'pharmacy');
    await open(page, '/pharmacy/surplus');

    const form = page.getByRole('form', { name: 'Declare surplus' });
    await expect(form.getByRole('tab', { name: 'Medicine' })).toHaveAttribute('aria-selected', 'true');
    await form.getByLabel('Medicine').fill(medicine);
    await form.getByLabel('Quantity').fill('7');
    await form.getByLabel('Unit').fill('boxes');
    await form.getByRole('button', { name: 'Declare surplus' }).click();
    await expect(page.getByText('Surplus declared')).toBeVisible();
    await expect(form.getByLabel('Medicine')).toHaveValue('');

    const mine = page.getByRole('list', { name: 'Your surplus' });
    await expect(mine.getByTestId('surplus-row').filter({ hasText: medicine })).toContainText('7 boxes');

    await page.getByRole('link', { name: 'Market', exact: true }).click();
    await expect(page).toHaveURL(/\/pharmacy\/market$/);
    const site = page.getByTestId('market-site').filter({ has: page.getByRole('heading', { name: 'Pharmacie Centrale de Tunisie' }) });
    await expect(site.getByTestId('surplus-row').filter({ hasText: medicine })).toContainText('7 boxes');
    await expect(site).toContainText('Your site');

    await page.getByRole('tab', { name: 'Blood' }).click();
    await expect(page.getByTestId('surplus-row').filter({ hasText: medicine })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Medicines' }).click();
    await expect(page.getByTestId('surplus-row').filter({ hasText: medicine })).toHaveCount(1);
    await context.close();
  });

  test('declaring without a name shows the inline error, nothing is sent', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'pharmacy');
    await open(page, '/pharmacy/surplus');
    let posted = false;
    page.on('request', (r) => r.method() === 'POST' && r.url().includes('/api/stocks/surplus') && (posted = true));
    // The button is soft-disabled (aria-disabled, still clickable so it can explain what is missing);
    // Playwright skips aria-disabled elements unless forced.
    await page.getByRole('form', { name: 'Declare surplus' }).getByRole('button', { name: 'Declare surplus' }).click({ force: true });
    await expect(page.getByText('Enter the medicine name.')).toBeVisible();
    expect(posted).toBe(false);
    await context.close();
  });
});

test.describe('admin', () => {
  test('users: role filter and search', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'admin');
    await open(page, '/admin');
    const rows = page.getByTestId('user-row').locator('visible=true');
    await expect(rows.first()).toBeVisible();
    const total = await rows.count();
    expect(total).toBeGreaterThanOrEqual(15);
    await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeVisible();
    await expect(page.getByText(new RegExp(`^${total} active accounts$`))).toBeVisible();

    const filter = page.getByRole('tablist', { name: 'Filter users by role' });
    await filter.getByRole('tab', { name: 'Hospitals' }).click();
    await expect(rows.filter({ hasText: 'Hôpital Charles Nicolle' })).toHaveCount(1);
    await expect(rows.filter({ hasText: 'Amira' })).toHaveCount(0);
    for (const r of await rows.all()) await expect(r).toContainText('Hospital');

    await filter.getByRole('tab', { name: 'Donors' }).click();
    await expect(rows.filter({ hasText: 'Amira Trabelsi' })).toHaveCount(1);
    await expect(rows.filter({ hasText: 'Hôpital' })).toHaveCount(0);

    await filter.getByRole('tab', { name: 'Pharmacies' }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Pharmacie Centrale');

    await filter.getByRole('tab', { name: 'All' }).click();
    await page.getByRole('searchbox', { name: 'Search users' }).fill('amira');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Amira Trabelsi');

    await page.getByRole('searchbox', { name: 'Search users' }).fill('zz-no-such-user');
    await expect(page.getByText('No match')).toBeVisible();
    await page.getByRole('button', { name: 'Clear search' }).first().click();
    await expect(rows).toHaveCount(total);
    await context.close();
  });

  test('platform: the six services are up', async ({ browser }) => {
    const { context, page } = await savedSession(browser, 'admin');
    await open(page, '/admin/platform');
    const cards = page.getByTestId('service-card');
    await expect(cards).toHaveCount(6);
    for (const c of await cards.all()) await expect(c).toHaveAttribute('data-status', 'UP');
    for (const name of ['Users', 'Requests', 'Appointments', 'Stock', 'Donations', 'Matching']) {
      await expect(cards.filter({ has: page.getByText(name, { exact: true }) })).toHaveCount(1);
    }
    await expect(page.getByTestId('platform-summary')).toContainText('All services are up');
    await expect(page.getByRole('link', { name: /API documentation/ })).toHaveAttribute('href', 'http://localhost:8080/swagger-ui.html');
    await expect(page.getByRole('link', { name: /Service registry/ })).toHaveAttribute('href', 'http://localhost:8761');
    await context.close();
  });

  test('deactivates a QA user it created (and only that one)', async ({ browser }) => {
    // A throwaway donor with a MediLink profile, created for this test.
    const qa = await createQaDonor('qa-deact');
    const api = await gatewayAs(qa.username, qa.password);
    const created = await api.post('/api/users', {
      data: { firstName: qa.firstName, lastName: qa.lastName, email: qa.email, role: 'DONOR', bloodGroup: 'AB+', latitude: 36.81, longitude: 10.17, city: 'Tunis' },
    });
    expect(created.status(), await created.text()).toBe(201);
    const qaId: number = (await created.json()).id;
    await api.dispose();

    const { context, page } = await savedSession(browser, 'admin');
    await open(page, '/admin');
    const rows = page.getByTestId('user-row').locator('visible=true');
    const before = await rows.count();
    await page.getByRole('searchbox', { name: 'Search users' }).fill(qa.email);
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText(qa.fullName);

    await rows.first().getByRole('button', { name: `Deactivate ${qa.fullName}` }).click();
    const dialog = page.getByRole('alertdialog', { name: `Deactivate ${qa.fullName}?` });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Deactivate' }).click();
    await expect(page.getByText(`${qa.fullName} deactivated`)).toBeVisible();
    await expect(rows).toHaveCount(0);

    await page.getByRole('button', { name: 'Clear search' }).first().click();
    await expect(rows).toHaveCount(before - 1);

    // Cross-check: gone from the active list, the demo accounts are untouched.
    const admin = await gatewayAs('admin');
    const users: Array<{ id: number }> = await (await admin.get('/api/users')).json();
    await admin.dispose();
    expect(users.map((u) => u.id)).not.toContain(qaId);
    expect(users.map((u) => u.id)).toEqual(expect.arrayContaining([1, 2, 3, 4, 5]));
    await context.close();
  });
});
