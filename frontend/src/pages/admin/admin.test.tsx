import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { API, adminUser, donorsById, health, pendingHospital, pendingPharmacy } from '@/test/fixtures';

const asAdmin = () => server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json(adminUser)));

describe('Admin users', () => {
  it('filters by role on the server, searches locally and deactivates after confirmation', async () => {
    asAdmin();
    let deleted: string | undefined;
    const roles: Array<string | null> = [];
    server.use(
      http.get(`${API}/api/users`, ({ request }) => {
        const role = new URL(request.url).searchParams.get('role');
        roles.push(role);
        const all = Object.values(donorsById).filter((u) => String(u.id) !== deleted);
        return HttpResponse.json(role ? all.filter((u) => u.role === role) : all);
      }),
      http.delete(`${API}/api/users/:id`, ({ params }) => {
        deleted = params.id as string;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const user = userEvent.setup();
    const { router } = renderApp('/', { roles: ['admin'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));

    const table = await screen.findByRole('table');
    expect(within(table).getAllByTestId('user-row')).toHaveLength(6);
    // The admin can't deactivate themselves.
    expect(within(table).getByText('You')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Donors' }));
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByTestId('user-row')).toHaveLength(3));
    expect(roles).toContain('DONOR');

    await user.type(screen.getByRole('searchbox', { name: 'Search users' }), 'sousse');
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByTestId('user-row')).toHaveLength(1));

    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Deactivate Sami Bouazizi' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Deactivate Sami Bouazizi?' });
    await user.click(within(dialog).getByRole('button', { name: 'Deactivate' }));
    await waitFor(() => expect(deleted).toBe('15'));
    expect(await screen.findByText('Sami Bouazizi deactivated')).toBeInTheDocument();
    expect(await screen.findByText('No match')).toBeInTheDocument();
  });
});

describe('Admin platform', () => {
  it('renders the 6 services with their status and the tool links', async () => {
    asAdmin();
    server.use(
      http.get(`${API}/api/platform/health`, () =>
        HttpResponse.json(health.map((s) => (s.service === 'donation-service' ? { ...s, status: 'DOWN', instances: 0 } : s))),
      ),
    );
    renderApp('/admin/platform', { roles: ['admin'] });
    const cards = await screen.findAllByTestId('service-card');
    expect(cards).toHaveLength(6);
    expect(cards.filter((c) => c.dataset.status === 'UP')).toHaveLength(5);
    expect(screen.getByLabelText('Donations: down, 0 instances')).toBeInTheDocument();
    expect(screen.getByLabelText('Users: up, 1 instance')).toBeInTheDocument();
    expect(screen.getByTestId('platform-summary')).toHaveTextContent('1 of 6 services is down');
    expect(screen.getByRole('link', { name: /API documentation/ })).toHaveAttribute('href', 'http://localhost:8080/swagger-ui.html');
    expect(screen.getByRole('link', { name: /Service registry/ })).toHaveAttribute('href', 'http://localhost:8761');
  });

  it('says so when every service is up', async () => {
    asAdmin();
    renderApp('/admin/platform', { roles: ['admin'] });
    expect(await screen.findByText('All services are up')).toBeInTheDocument();
  });
});

describe('Admin pending sites', () => {
  /** A queue held by the fake server, so approve / reject really change what the next GET returns. */
  function queue(fail?: 'approve') {
    const state = { list: [pendingHospital, pendingPharmacy], approved: [] as string[], rejected: [] as Array<{ id: string; body: unknown }> };
    server.use(
      http.get(`${API}/api/users/pending`, () => HttpResponse.json(state.list)),
      http.post(`${API}/api/users/:id/approve`, ({ params }) => {
        if (fail === 'approve') return HttpResponse.json({ title: 'Unavailable', status: 503, detail: 'Keycloak is unreachable. Nothing was changed, try again.' }, { status: 503 });
        state.approved.push(params.id as string);
        state.list = state.list.filter((u) => String(u.id) !== params.id);
        return HttpResponse.json({ ...pendingHospital, status: 'ACTIVE' });
      }),
      http.post(`${API}/api/users/:id/reject`, async ({ params, request }) => {
        state.rejected.push({ id: params.id as string, body: await request.json() });
        state.list = state.list.filter((u) => String(u.id) !== params.id);
        return HttpResponse.json({ ...pendingPharmacy, status: 'REJECTED' });
      }),
    );
    return state;
  }
  const badge = () => within(screen.getByRole('link', { name: /pending sites/i })).queryByText(/^\d+$/)?.textContent;

  it('counts pending sites in the nav and approves after confirmation', async () => {
    asAdmin();
    const state = queue();
    const user = userEvent.setup();
    renderApp('/admin/pending', { roles: ['admin'] });

    const cards = await screen.findAllByTestId('pending-site');
    expect(cards).toHaveLength(2);
    await waitFor(() => expect(badge()).toBe('2'));
    const hospital = screen.getByRole('listitem', { name: 'Clinique El Menzah' });
    expect(hospital).toHaveTextContent('Hospital');
    expect(hospital).toHaveTextContent('MS-2019-0412');
    expect(hospital).toHaveTextContent('12 Rue du Lac Biwa, El Menzah 6, Ariana');
    expect(hospital).toHaveTextContent('Leila Gharbi');
    expect(hospital).toHaveTextContent('+216 71 234 567');
    expect(within(hospital).getByTestId('map')).toHaveTextContent('Clinique El Menzah');

    await user.click(within(hospital).getByRole('button', { name: 'Approve Clinique El Menzah' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Approve Clinique El Menzah?' });
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    // Optimistic: the card leaves at once.
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Clinique El Menzah' })).not.toBeInTheDocument());
    expect(await screen.findByText('Hospital approved')).toBeInTheDocument();
    expect(state.approved).toEqual(['21']);
    await waitFor(() => expect(badge()).toBe('1'));
  });

  it('rejects only with a reason, and sends it', async () => {
    asAdmin();
    const state = queue();
    const user = userEvent.setup();
    renderApp('/admin/pending', { roles: ['admin'] });

    const pharmacy = await screen.findByRole('listitem', { name: 'Pharmacie Ennasr' });
    await user.click(within(pharmacy).getByRole('button', { name: 'Reject Pharmacie Ennasr' }));
    const sheet = await screen.findByRole('dialog', { name: 'Reject Pharmacie Ennasr?' });
    await user.click(within(sheet).getByRole('button', { name: 'Reject registration' }));
    expect(await within(sheet).findByText('Say why, so the site knows what to fix')).toBeInTheDocument();
    expect(state.rejected).toEqual([]);

    await user.type(within(sheet).getByLabelText('Reason for the site'), 'The licence number is not in the Order of Pharmacists register.');
    await user.click(within(sheet).getByRole('button', { name: 'Reject registration' }));
    await waitFor(() => expect(state.rejected).toEqual([{ id: '22', body: { reason: 'The licence number is not in the Order of Pharmacists register.' } }]));
    expect(await screen.findByText('Rejected')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('listitem', { name: 'Pharmacie Ennasr' })).not.toBeInTheDocument());
  });

  it('puts the card back when approval fails', async () => {
    asAdmin();
    queue('approve');
    const user = userEvent.setup();
    renderApp('/admin/pending', { roles: ['admin'] });
    const hospital = await screen.findByRole('listitem', { name: 'Clinique El Menzah' });
    await user.click(within(hospital).getByRole('button', { name: 'Approve Clinique El Menzah' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('Keycloak is unreachable. Nothing was changed, try again.')).toBeInTheDocument();
    expect(await screen.findByRole('listitem', { name: 'Clinique El Menzah' })).toBeInTheDocument();
  });
});
