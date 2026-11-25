import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { API, adminUser, donorsById, health } from '@/test/fixtures';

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
