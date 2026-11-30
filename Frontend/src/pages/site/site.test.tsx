import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { API, adminUser, donor, hospitalUser, pendingHospital, pendingPharmacy, pharmacyUser, rejectedHospital } from '@/test/fixtures';
import { reloadApp } from '@/lib/reload';

vi.mock('@/lib/reload', () => ({ reloadApp: vi.fn() }));

const noProfile = () =>
  server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json({ title: 'Not found', status: 404, detail: 'No profile for this user' }, { status: 404 })));
const meIs = (u: object) => server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json(u)));

const newHospitalProfile = { sub: 'newhospital', username: 'newhospital', givenName: 'Leila', familyName: 'Gharbi', email: 'direction@clinique-elmenzah.tn' };

describe('Hospital and pharmacy onboarding', () => {
  it('chooses the hospital onboarding from the token client and posts the exact body to /registrations', async () => {
    noProfile();
    let posted: unknown;
    server.use(
      http.post(`${API}/api/users/registrations`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json({ ...pendingHospital, ...(posted as object), id: 30 }, { status: 201 });
      }),
    );
    const user = userEvent.setup();
    // Fresh account: Keycloak's default donor role, token issued by the hospital client.
    renderApp('/', { roles: ['donor'], clientId: 'medilink-hospital', profile: newHospitalProfile });

    expect(await screen.findByRole('heading', { level: 1, name: 'Register your hospital' })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-role', 'hospital');
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuetext', 'Step 1 of 4: Organisation');

    // Nothing filled: the reason says what is missing and a click reveals the field errors.
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByText('Enter the hospital’s official name')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Hospital name'), 'Clinique El Menzah');
    await user.type(screen.getByLabelText('Registration number'), 'ms-2019-0412');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Where is the hospital?' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('Street address'), '12 Rue du Lac Biwa, El Menzah 6');
    await user.type(screen.getByLabelText('City'), 'Ariana');
    expect(screen.getByTestId('submit-reason')).toHaveTextContent('Place the pin on the hospital');
    await user.click(screen.getByRole('button', { name: 'Move the pin to Ariana' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Who should we call?' })).toBeInTheDocument();
    expect(screen.getByLabelText('First name')).toHaveValue('Leila');
    await user.type(screen.getByLabelText('Contact phone'), '71234567');
    await user.tab();
    expect(screen.getByLabelText('Contact phone')).toHaveValue('+216 71 234 567');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Check your registration' })).toBeInTheDocument();
    expect(screen.getByText('MS-2019-0412')).toBeInTheDocument();
    expect(screen.getByTestId('submit-summary')).toHaveTextContent('Sends Clinique El Menzah to MediLink for verification.');
    await user.click(screen.getByRole('button', { name: 'Send for verification' }));

    await waitFor(() =>
      expect(posted).toEqual({
        firstName: 'Leila',
        lastName: 'Gharbi',
        email: 'direction@clinique-elmenzah.tn',
        phone: '+216 71 234 567',
        role: 'HOSPITAL',
        bloodGroup: null,
        siteName: 'Clinique El Menzah',
        licenseNumber: 'MS-2019-0412',
        address: '12 Rue du Lac Biwa, El Menzah 6',
        city: 'Ariana',
        latitude: 36.8625,
        longitude: 10.1956,
      }),
    );
    // The answer is PENDING_VERIFICATION: the verification screen replaces the form.
    expect(await screen.findByRole('heading', { level: 1, name: 'We’re verifying Clinique El Menzah' })).toBeInTheDocument();
  });

  it('prefers the role stored before the redirect over the token client', async () => {
    noProfile();
    sessionStorage.setItem('medilink.signupRole', 'pharmacy');
    renderApp('/', { roles: ['donor'], clientId: 'medilink-frontend', profile: newHospitalProfile });
    expect(await screen.findByRole('heading', { level: 1, name: 'Register your pharmacy' })).toBeInTheDocument();
    expect(screen.getByLabelText('Licence number')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-role', 'pharmacy');
  });

  it('keeps the donor onboarding for a donor sign-up', async () => {
    noProfile();
    sessionStorage.setItem('medilink.signupRole', 'donor');
    renderApp('/', { roles: ['donor'], clientId: 'medilink-frontend' });
    expect(await screen.findByRole('heading', { level: 1, name: 'Welcome to MediLink' })).toBeInTheDocument();
  });
});

describe('Verification screens', () => {
  it('shows only the pending screen while a hospital waits, and "Check again" reloads once it is active', async () => {
    let status = 'PENDING_VERIFICATION';
    server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json({ ...pendingHospital, status })));
    const onRefresh = vi.fn(async () => true);
    const user = userEvent.setup();
    renderApp('/hospital', { roles: [], clientId: 'medilink-hospital', onRefresh });

    expect(await screen.findByRole('heading', { level: 1, name: 'We’re verifying Clinique El Menzah' })).toBeInTheDocument();
    expect(screen.getByText('Waiting for verification')).toBeInTheDocument();
    expect(screen.getByText('New hospitals are reviewed by MediLink before they go live. It usually takes one working day.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'What we check' })).toHaveTextContent('MS-2019-0412');
    expect(screen.getByRole('region', { name: 'What happens next' })).toBeInTheDocument();
    const sent = screen.getByRole('region', { name: 'What you sent' });
    expect(within(sent).getByText('12 Rue du Lac Biwa, El Menzah 6, Ariana')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-role', 'hospital');

    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Still waiting. An admin hasn’t checked Clinique El Menzah yet.')).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(reloadApp).not.toHaveBeenCalled();

    status = 'ACTIVE';
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(reloadApp).toHaveBeenCalledOnce());
    expect(onRefresh).toHaveBeenCalledTimes(2);
  });

  it('shows a pending pharmacy in green', async () => {
    meIs(pendingPharmacy);
    renderApp('/', { roles: [] });
    expect(await screen.findByRole('heading', { level: 1, name: 'We’re verifying Pharmacie Ennasr' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'What we check' })).toHaveTextContent('Order of Pharmacists register');
    expect(document.documentElement).toHaveAttribute('data-role', 'pharmacy');
  });

  it('shows the rejected screen with the reason', async () => {
    meIs(rejectedHospital);
    renderApp('/', { roles: [] });
    expect(await screen.findByRole('heading', { level: 1, name: 'We couldn’t verify Clinique El Menzah' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Reason from the MediLink teamThe registration number MS-2019-0412 belongs to another clinic. Send the number on your own licence.',
    );
    expect(screen.getByRole('region', { name: 'What you can do' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Sign out' }).length).toBeGreaterThan(0);
  });
});

describe('Role accent', () => {
  it.each([
    ['donor', '/donor', donor],
    ['hospital', '/hospital', hospitalUser],
    ['pharmacy', '/pharmacy', pharmacyUser],
    ['admin', '/admin', adminUser],
  ] as const)('sets <html data-role="%s"> in its area', async (role, path, me) => {
    meIs(me);
    const { unmount } = renderApp(path, { roles: [role] });
    await screen.findByRole('navigation', { name: 'Main' });
    expect(document.documentElement).toHaveAttribute('data-role', role);
    unmount();
    expect(document.documentElement).not.toHaveAttribute('data-role');
  });
});
