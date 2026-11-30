import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format } from 'date-fns';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { API, paracetamolSurplus, pharmacyUser, stockItem } from '@/test/fixtures';

const asPharmacy = () =>
  server.use(
    http.get(`${API}/api/users/me`, () => HttpResponse.json(pharmacyUser)),
    http.get(`${API}/api/stocks/site/4`, () => HttpResponse.json({ siteId: 4, siteName: pharmacyUser.siteName, items: [paracetamolSurplus] })),
  );

describe('Pharmacy', () => {
  it('shows its stock with the medicines first', async () => {
    asPharmacy();
    const { router } = renderApp('/', { roles: ['pharmacy'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/pharmacy'));
    expect(await within(await screen.findByRole('table')).findByText('Paracetamol 500mg')).toBeInTheDocument();
    // The pharmacy holds no blood: no wall of zero tiles, just one line.
    expect(screen.queryAllByTestId('blood-tile')).toHaveLength(0);
    expect(screen.getByText('This site holds no blood. Blood you declare as surplus shows up here.')).toBeInTheDocument();
  });

  it('declares a medicine surplus with the exact POST body', async () => {
    asPharmacy();
    let posted: unknown;
    server.use(
      http.post(`${API}/api/stocks/surplus`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json(stockItem({ id: 'ibu', siteId: 4, type: 'MEDICINE', bloodGroup: null, medicineName: 'Ibuprofen 400mg', quantity: 30, unit: 'boxes', surplus: true }), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderApp('/pharmacy/surplus', { roles: ['pharmacy'] });

    const form = await screen.findByRole('form', { name: 'Declare surplus' });
    await user.click(within(form).getByRole('button', { name: 'Declare surplus' }));
    expect(within(form).getByText('Enter the medicine name.')).toBeInTheDocument();

    await user.type(within(form).getByLabelText('Medicine'), 'Ibuprofen 400mg');
    const qty = within(form).getByLabelText('Quantity');
    await user.clear(qty);
    await user.type(qty, '30');
    // Date picker: open it, move three days forward with the keyboard, pick with Enter.
    await user.click(within(form).getByRole('button', { name: /Expires \(optional\)/ }));
    const picker = await screen.findByRole('dialog', { name: 'Expires (optional)' });
    await waitFor(() => expect(within(picker).getByRole('button', { name: format(new Date(), 'EEEE d MMMM yyyy') })).toHaveFocus());
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{Enter}');
    const expiresAt = format(addDays(new Date(), 3), 'yyyy-MM-dd');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Expires (optional)' })).not.toBeInTheDocument());
    expect(within(form).getByRole('button', { name: /Expires \(optional\)/ })).toHaveAccessibleName(`Expires (optional) ${format(addDays(new Date(), 3), 'EEE d MMM yyyy')}`);
    await user.click(within(form).getByRole('button', { name: 'Declare surplus' }));

    await waitFor(() =>
      expect(posted).toEqual({ siteId: 4, siteName: 'Pharmacie Centrale de Tunisie', type: 'MEDICINE', medicineName: 'Ibuprofen 400mg', quantity: 30, expiresAt }),
    );
    expect(await screen.findByText('Surplus declared')).toBeInTheDocument();
  });

  it('declares a blood surplus with the blood group', async () => {
    asPharmacy();
    let posted: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/api/stocks/surplus`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json(stockItem({ siteId: 4, bloodGroup: 'B+', quantity: 1, surplus: true }), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    renderApp('/pharmacy/surplus', { roles: ['pharmacy'] });
    const form = await screen.findByRole('form', { name: 'Declare surplus' });
    await user.click(within(form).getByRole('tab', { name: 'Blood' }));
    await user.click(within(form).getByRole('radio', { name: 'B+' }));
    await user.click(within(form).getByRole('button', { name: 'Declare surplus' }));
    await waitFor(() => expect(posted).toMatchObject({ siteId: 4, type: 'BLOOD', bloodGroup: 'B+', quantity: 1 }));
    expect(posted).not.toHaveProperty('medicineName');
  });

  it('groups the surplus market by site, other sites first', async () => {
    asPharmacy();
    server.use(
      http.get(`${API}/api/stocks/surplus`, ({ request }) => {
        const type = new URL(request.url).searchParams.get('type');
        const all = [paracetamolSurplus, stockItem({ id: 'b', siteId: 3, siteName: 'Hôpital Abderrahmen Mami', bloodGroup: 'O+', quantity: 6, surplus: true })];
        return HttpResponse.json(type ? all.filter((i) => i.type === type) : all);
      }),
    );
    const user = userEvent.setup();
    renderApp('/pharmacy/market', { roles: ['pharmacy'] });
    const sites = await screen.findAllByTestId('market-site');
    expect(sites.map((s) => within(s).getByRole('heading').textContent)).toEqual(['Hôpital Abderrahmen Mami', 'Pharmacie Centrale de Tunisie']);
    expect(within(sites[1]!).getByText('Your site')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Blood' }));
    await waitFor(() => expect(screen.getAllByTestId('market-site')).toHaveLength(1));
  });

  it('lists the network’s urgent needs read-only', async () => {
    asPharmacy();
    renderApp('/pharmacy/needs', { roles: ['pharmacy'] });
    const list = await screen.findByRole('list', { name: 'Urgent needs' });
    expect(within(list).getByText('Hôpital Charles Nicolle')).toBeInTheDocument();
    expect(within(list).queryByRole('link')).not.toBeInTheDocument();
  });
});
