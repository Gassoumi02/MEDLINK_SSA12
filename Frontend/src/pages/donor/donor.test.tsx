import { describe, expect, it } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { addDays, format } from 'date-fns';
import { API, alert, appointment, donor, hospitalUser, notEligible, slotsFor, tomorrow } from '@/test/fixtures';

describe('Donor home', () => {
  it('renders the alerts with hospital, blood group, urgency, distance and unread state', async () => {
    renderApp('/donor');
    const list = await screen.findByRole('list', { name: 'Alerts' });
    const rows = within(list).getAllByTestId('alert-row');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Hôpital Charles Nicolle')).toBeInTheDocument();
    expect(within(rows[0]!).getByLabelText('Blood group O-')).toHaveTextContent('O−');
    expect(within(rows[0]!).getByText('Critical')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('1.8 km')).toBeInTheDocument();
    expect(within(rows[0]!).getByText('4 min ago')).toBeInTheDocument();
    expect(within(rows[0]!).getByRole('link')).toHaveAccessibleName(/^Unread\./);
    expect(within(rows[1]!).getByRole('link')).not.toHaveAccessibleName(/^Unread\./);
    expect(screen.getByText('1 new')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Amira/ })).toBeInTheDocument();
  });

  it('shows the friendly empty state when there is no alert', async () => {
    server.use(http.get(`${API}/api/matching/donor/:id/alerts`, () => HttpResponse.json([])));
    renderApp('/donor');
    expect(await screen.findByText('No alerts right now')).toBeInTheDocument();
  });

  it('eligibility: green "You can donate" when eligible', async () => {
    renderApp('/donor');
    const card = await screen.findByTestId('eligibility-card');
    expect(card).toHaveAttribute('data-eligible', 'true');
    expect(within(card).getByText('You can donate')).toBeInTheDocument();
    expect(within(card).getByText('No donation recorded yet')).toBeInTheDocument();
  });

  it('eligibility: orange "Next donation from {date}" with the days left when not eligible', async () => {
    const e = notEligible();
    server.use(http.get(`${API}/api/donations/donor/:id/eligibility`, () => HttpResponse.json(e)));
    renderApp('/donor');
    const card = await screen.findByTestId('eligibility-card');
    expect(card).toHaveAttribute('data-eligible', 'false');
    expect(within(card).getByRole('heading')).toHaveTextContent(/^Next donation from \d{1,2} \w+$/);
    expect(within(card).getByText('36')).toBeInTheDocument();
    expect(within(card).getByText('days left')).toBeInTheDocument();
  });

  it('eligibility: an inline error with retry when the donation service fails', async () => {
    server.use(
      http.get(`${API}/api/donations/donor/:id/eligibility`, () =>
        HttpResponse.json({ title: 'Service unavailable', status: 503, detail: 'donation-service is unavailable, please try again later' }, { status: 503 }),
      ),
    );
    renderApp('/donor');
    expect(await screen.findByText('This didn’t load')).toBeInTheDocument();
    expect(screen.getAllByText('donation-service is unavailable, please try again later').length).toBeGreaterThan(0);
  });
});

async function pickTomorrowSlot(user: ReturnType<typeof userEvent.setup>) {
  const strip = await screen.findByRole('radiogroup', { name: 'Choose a day' });
  await user.click(within(strip).getAllByRole('radio')[1]!);
  const morning = await screen.findByRole('radiogroup', { name: 'Morning slots' });
  // 08:30 is full: it must be disabled.
  expect(within(morning).getByRole('radio', { name: '08:30, full' })).toBeDisabled();
  await user.click(within(morning).getByRole('radio', { name: '09:00, 2 places left' }));
  await user.click(screen.getByRole('button', { name: /^Book 09:00, tomorrow$/ }));
  return screen.findByRole('dialog', { name: 'Confirm your slot' });
}

describe('Alert detail and booking', () => {
  it('shows the need, marks the alert read on open, and books a slot with a success animation', async () => {
    let readCalled = false;
    let posted: unknown;
    server.use(
      http.patch(`${API}/api/matching/donor/5/alerts/alert-1/read`, () => {
        readCalled = true;
        return HttpResponse.json({ ...alert, read: true });
      }),
      http.post(`${API}/api/appointments`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json(appointment({ id: 42 }), { status: 201 });
      }),
    );
    const user = userEvent.setup();
    const { router } = renderApp('/donor/alerts/alert-1');

    expect(await screen.findByRole('heading', { name: 'Hôpital Charles Nicolle', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('4 units')).toBeInTheDocument();
    expect(screen.getByText('Hémorragie post-partum')).toBeInTheDocument();
    expect(screen.getByTestId('map')).toHaveTextContent('Hôpital Charles Nicolle, You');
    await waitFor(() => expect(readCalled).toBe(true));

    const dialog = await pickTomorrowSlot(user);
    expect(within(dialog).getByText('Tomorrow')).toBeInTheDocument();
    expect(within(dialog).getByText('09:00 – 09:30')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Book this slot' }));

    expect(await screen.findByTestId('booking-success')).toBeInTheDocument();
    expect(posted).toEqual({ donorId: 5, requestId: 'demo-o-neg-charles-nicolle', siteId: 2, slotStart: `${tomorrow()}T09:00:00` });
    expect(await screen.findByText('Booked for tomorrow at 09:00')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/donor/appointments'), { timeout: 3000 });
  });

  it('booking refused with 503 shows the ProblemDetail detail in a toast', async () => {
    server.use(
      http.post(`${API}/api/appointments`, () =>
        HttpResponse.json(
          {
            type: 'about:blank',
            title: 'Matching service unavailable',
            status: 503,
            detail: 'Booking refused: matching service unavailable, please try again later',
            instance: '/api/appointments',
          },
          { status: 503, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      ),
    );
    const user = userEvent.setup();
    renderApp('/donor/alerts/alert-1');
    const dialog = await pickTomorrowSlot(user);
    await user.click(within(dialog).getByRole('button', { name: 'Book this slot' }));

    const toast = await screen.findByRole('alert');
    expect(toast).toHaveTextContent('Booking refused: matching service unavailable, please try again later');
    expect(screen.queryByTestId('booking-success')).not.toBeInTheDocument();
    // The sheet stays open so the donor can try again.
    expect(screen.getByRole('dialog', { name: 'Confirm your slot' })).toBeInTheDocument();
  });

  it('pauses booking when the donor is not eligible yet, but still shows the need and the map', async () => {
    const e = notEligible();
    server.use(http.get(`${API}/api/donations/donor/:id/eligibility`, () => HttpResponse.json(e)));
    renderApp('/donor/alerts/alert-1');

    expect(await screen.findByRole('heading', { name: 'Hôpital Charles Nicolle', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('4 units')).toBeInTheDocument();
    expect(screen.getByTestId('map')).toHaveTextContent('Hôpital Charles Nicolle, You');

    const notice = await screen.findByText(/^You can donate again from \d{1,2} \w+$/);
    expect(notice.closest('[role="alert"]')).toBeInTheDocument();
    // Days stay browsable; the slots of every day are disabled.
    const strip = screen.getByRole('radiogroup', { name: 'Choose a day' });
    await userEvent.setup().click(within(strip).getAllByRole('radio')[1]!);
    const morning = await screen.findByRole('radiogroup', { name: 'Morning slots' });
    expect(screen.getByTestId('slot-fieldset')).toBeDisabled();
    for (const slot of within(morning).getAllByRole('radio')) expect(slot).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Booking paused' })).toBeDisabled();
  });

  it('starts on the first day that has room (B4)', async () => {
    const later = format(addDays(new Date(), 2), 'yyyy-MM-dd');
    server.use(
      http.get(`${API}/api/appointments/site/:siteId/slots`, ({ request }) => {
        const date = new URL(request.url).searchParams.get('date')!;
        return HttpResponse.json(date === later ? slotsFor(date) : []);
      }),
    );
    renderApp('/donor/alerts/alert-1');
    const strip = await screen.findByRole('radiogroup', { name: 'Choose a day' });
    const target = within(strip).getByRole('radio', { name: format(addDays(new Date(), 2), 'EEEE d MMMM') });
    await waitFor(() => expect(target).toHaveAttribute('aria-checked', 'true'));
    expect(await screen.findByRole('radiogroup', { name: 'Morning slots' })).toBeInTheDocument();
    expect(screen.queryByText('No free slot left this day. Try another day.')).not.toBeInTheDocument();
  });

  it('shows only the paused notice when booking is paused and no day has a slot (B4)', async () => {
    const e = notEligible();
    server.use(
      http.get(`${API}/api/donations/donor/:id/eligibility`, () => HttpResponse.json(e)),
      http.get(`${API}/api/appointments/site/:siteId/slots`, () => HttpResponse.json([])),
    );
    renderApp('/donor/alerts/alert-1');
    expect(await screen.findByText(/^You can donate again from \d{1,2} \w+$/)).toBeInTheDocument();
    const strip = await screen.findByRole('radiogroup', { name: 'Choose a day' });
    const last = within(strip).getAllByRole('radio').at(-1)!;
    await waitFor(() => expect(last).toHaveAttribute('aria-checked', 'true'));
    expect(screen.queryByText('No free slot left this day. Try another day.')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Booking paused' })).toBeDisabled();
  });


  it('shows an empty state for an unknown alert', async () => {
    renderApp('/donor/alerts/nope');
    expect(await screen.findByText('This alert isn’t available')).toBeInTheDocument();
  });
});

describe('My appointments', () => {
  it('splits upcoming and past, and cancels after confirmation', async () => {
    let cancelled = false;
    server.use(
      http.get(`${API}/api/appointments/donor/5`, () =>
        HttpResponse.json([
          appointment({ id: 1 }),
          appointment({ id: 2, status: 'COMPLETED', slotStart: '2026-01-10T09:00:00', slotEnd: '2026-01-10T09:30:00' }),
        ]),
      ),
      http.patch(`${API}/api/appointments/1/cancel`, () => {
        cancelled = true;
        return HttpResponse.json(appointment({ id: 1, status: 'CANCELLED' }));
      }),
    );
    const user = userEvent.setup();
    renderApp('/donor/appointments');

    const rows = await screen.findAllByTestId('appointment-row');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText('Booked')).toBeInTheDocument();
    expect(await within(rows[0]!).findByText('Hôpital Charles Nicolle')).toBeInTheDocument();

    await user.click(within(rows[0]!).getByRole('button', { name: 'Cancel' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Cancel this appointment?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel appointment' }));
    await waitFor(() => expect(cancelled).toBe(true));
    expect(await screen.findByText('Appointment cancelled')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Past' }));
    const past = await screen.findAllByTestId('appointment-row');
    expect(within(past[0]!).getByText('Completed')).toBeInTheDocument();
  });
});

describe('Profile', () => {
  it('shows personal info, the blood group badge and the donation history', async () => {
    server.use(
      http.get(`${API}/api/donations/donor/5`, () =>
        HttpResponse.json([
          { id: 'd1', donorId: 5, siteId: 2, requestId: null, appointmentId: null, bloodGroup: 'O-', quantity: 1, donatedAt: '2026-06-01T09:00:00Z', stockUpdated: true, stockRetries: 0, notes: null, createdAt: '2026-06-01T09:00:00Z' },
        ]),
      ),
    );
    renderApp('/donor/profile');
    expect(await screen.findByText('amira.trabelsi@example.com')).toBeInTheDocument();
    expect(await screen.findByText('1 June 2026')).toBeInTheDocument();
    expect(screen.getByText('1 donation with MediLink')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save location' })).toBeDisabled();
  });
  it('counts donations, not units (B5)', async () => {
    const d = (id: string, quantity: number, day: string) => ({
      id, donorId: 5, siteId: 2, requestId: null, appointmentId: null, bloodGroup: 'O-', quantity, donatedAt: `${day}T09:00:00Z`, stockUpdated: true, stockRetries: 0, notes: null, createdAt: `${day}T09:00:00Z`,
    });
    server.use(http.get(`${API}/api/donations/donor/5`, () => HttpResponse.json([d('d1', 2, '2026-03-01'), d('d2', 3, '2026-06-01')])));
    renderApp('/donor/profile');
    expect(await screen.findByText('2 donations with MediLink')).toBeInTheDocument();
    expect(screen.queryByText('5 donations with MediLink')).not.toBeInTheDocument();
  });

});

describe('First-login onboarding', () => {
  it('runs the 3 steps, reviews them and posts the DONOR profile', async () => {
    let posted: Record<string, unknown> | undefined;
    server.use(
      http.get(`${API}/api/users/me`, () =>
        HttpResponse.json({ title: 'Not found', status: 404, detail: 'No profile for this user' }, { status: 404 }),
      ),
      http.post(`${API}/api/users/registrations`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ id: 16, keycloakId: 'newdonor', ...posted, address: null, siteName: null, active: true, createdAt: '', updatedAt: '' }, { status: 201 });
      }),
      http.get(`${API}/api/matching/donor/16/alerts`, () => HttpResponse.json([])),
      http.get(`${API}/api/donations/donor/16/eligibility`, () => HttpResponse.json({ donorId: 16, eligible: true, lastDonationDate: null, nextEligibleDate: null })),
      http.get(`${API}/api/appointments/donor/16`, () => HttpResponse.json([])),
    );
    const user = userEvent.setup();
    renderApp('/donor', { profile: { sub: 'newdonor', username: 'newdonor', givenName: 'New', familyName: 'Donor', email: 'new.donor@example.com' } });

    expect(await screen.findByRole('heading', { name: 'Welcome to MediLink' })).toBeInTheDocument();
    // Prefilled from the token.
    expect(screen.getByLabelText('First name')).toHaveValue('New');
    expect(screen.getByLabelText('Email')).toHaveValue('new.donor@example.com');
    await user.type(screen.getByLabelText('Phone (optional)'), '+216 22 333 444');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'What’s your blood type?' })).toBeInTheDocument();
    // Can't continue without a blood type.
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    expect(screen.getByText('Choose your blood type to continue.')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(8);
    await user.click(screen.getByRole('radio', { name: 'O+' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'Where do you live?' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('City (optional)'), 'Ariana');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'Check your details' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Create my profile' }));

    await waitFor(() =>
      expect(posted).toEqual({
        firstName: 'New',
        lastName: 'Donor',
        email: 'new.donor@example.com',
        phone: '+216 22 333 444',
        role: 'DONOR',
        bloodGroup: 'O+',
        latitude: 36.8065,
        longitude: 10.1815,
        city: 'Ariana',
      }),
    );
    // A success state says what happens next, then the home opens with the new profile.
    expect(await screen.findByRole('heading', { name: 'You’re on the donor list, New' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Go to my home' }));
    expect(await screen.findByRole('heading', { name: /, New$/ })).toBeInTheDocument();
  });
});

describe('Role routing', () => {
  it('redirects "/" to the role home and keeps donors out of other areas', async () => {
    const { router } = renderApp('/hospital');
    await waitFor(() => expect(router.state.location.pathname).toBe('/donor'));
  });

  it('sends a hospital from "/" to its dashboard', async () => {
    server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json(hospitalUser)));
    const { router } = renderApp('/', { roles: ['hospital'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/hospital'));
    expect(await screen.findByRole('heading', { name: 'Today', level: 1 })).toBeInTheDocument();
  });
});

describe('Onboarding validation and review', () => {
  const newDonor = () => {
    const calls: { posted?: Record<string, unknown> } = {};
    server.use(
      http.get(`${API}/api/users/me`, () => HttpResponse.json({ title: 'Not found', status: 404, detail: 'No profile for this user' }, { status: 404 })),
      http.post(`${API}/api/users/registrations`, async ({ request }) => {
        calls.posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ id: 16, keycloakId: 'newdonor', ...calls.posted, address: null, siteName: null, active: true, createdAt: '', updatedAt: '' }, { status: 201 });
      }),
    );
    renderApp('/donor', { profile: { sub: 'newdonor', username: 'newdonor', givenName: 'New', familyName: 'Donor', email: 'new.donor@example.com' } });
    return calls;
  };

  it('validates the phone on blur, live while correcting, and explains the blocked Continue', async () => {
    newDonor();
    const user = userEvent.setup();
    const phone = await screen.findByLabelText('Phone (optional)');
    await user.type(phone, '+216 22 33');
    // Not yet: errors wait until the field is left.
    expect(phone).not.toHaveAttribute('aria-invalid');
    await user.tab();
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(phone).toHaveAccessibleDescription('Enter a phone number like +216 20 123 456');
    // The primary action says why it can't go on, and stays on the step.
    const cont = screen.getByRole('button', { name: 'Continue' });
    expect(cont).toHaveAttribute('aria-disabled', 'true');
    expect(cont).toHaveAccessibleDescription('Fix the phone number, or leave it empty, to continue.');
    // Correcting it clears the error at once, and the number is tidied on blur.
    await user.type(phone, '3 444');
    expect(phone).not.toHaveAttribute('aria-invalid');
    await user.clear(phone);
    await user.type(phone, '0021622333444');
    await user.tab();
    expect(phone).toHaveValue('+216 22 333 444');
    expect(cont).not.toHaveAttribute('aria-disabled');

    // Names: clearing one shows how to fix it.
    const first = screen.getByLabelText('First name');
    await user.clear(first);
    await user.tab();
    expect(first).toHaveAccessibleDescription('Enter your first name');
    await user.type(first, 'N1');
    expect(first).toHaveAccessibleDescription('Use letters only in your first name');
  });

  it('reviews every detail, lets the donor edit a step, and posts exactly what was reviewed', async () => {
    const calls = newDonor();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Phone (optional)'), '22 333 444');
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await user.click(await screen.findByRole('radio', { name: 'A-' }));
    // The compatibility chips come from the ABO/Rh table.
    expect(within(screen.getByRole('list', { name: 'Can give to' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['A+', 'A−', 'AB+', 'AB−']);
    expect(within(screen.getByRole('list', { name: 'Can receive from' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['A−', 'O−']);
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Where do you live?' });
    await user.type(screen.getByLabelText('City (optional)'), 'sousse');
    // A known town offers to move the pin there (the fallback when location can't be shared).
    await user.click(screen.getByRole('button', { name: 'Move the pin to Sousse' }));
    expect(screen.getByTestId('pin-position')).toHaveTextContent('35.8256° N, 10.6084° E');
    await user.click(screen.getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('heading', { name: 'Check your details' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuetext', 'Step 4 of 4: Review');
    expect(screen.getByText('New Donor')).toBeInTheDocument();
    expect(screen.getByText('+216 22 333 444')).toBeInTheDocument();
    expect(screen.getByLabelText('Blood group A-')).toBeInTheDocument();
    expect(screen.getByText('A+, A−, AB+ and AB−')).toBeInTheDocument();
    expect(screen.getByText('35.8256° N, 10.6084° E')).toBeInTheDocument();
    expect(screen.getByTestId('submit-summary')).toHaveTextContent('Creates your A− donor profile in sousse.');

    // Edit jumps back to the step, and Continue brings the donor back through.
    await user.click(screen.getByRole('button', { name: 'Edit blood type' }));
    await user.click(await screen.findByRole('radio', { name: 'O-' }));
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Where do you live?' });
    await user.click(screen.getByRole('button', { name: 'Continue' }));
    await screen.findByRole('heading', { name: 'Check your details' });
    await user.click(screen.getByRole('button', { name: 'Create my profile' }));

    await waitFor(() =>
      expect(calls.posted).toEqual({
        firstName: 'New',
        lastName: 'Donor',
        email: 'new.donor@example.com',
        phone: '+216 22 333 444',
        role: 'DONOR',
        bloodGroup: 'O-',
        latitude: 35.8256,
        longitude: 10.6084,
        city: 'sousse',
      }),
    );
    expect(await screen.findByTestId('onboarding-success')).toHaveTextContent('Your O− donor profile is ready.');
    expect(screen.getByRole('heading', { name: 'What happens next' })).toBeInTheDocument();
  });
});

describe('Profile edit', () => {
  it('edits name, phone and city inline and PUTs the full profile', async () => {
    let put: Record<string, unknown> | undefined;
    server.use(
      http.put(`${API}/api/users/5`, async ({ request }) => {
        put = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...donor, ...put });
      }),
    );
    const user = userEvent.setup();
    renderApp('/donor/profile');
    await user.click(await screen.findByRole('button', { name: 'Edit personal information' }));
    const form = screen.getByTestId('personal-form');
    const save = within(form).getByRole('button', { name: 'Save changes' });
    // Nothing changed yet: disabled, with the reason.
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription('Change a detail to save.');

    const phone = within(form).getByLabelText('Phone (optional)');
    await user.clear(phone);
    await user.type(phone, '1234');
    await user.tab();
    expect(phone).toHaveAccessibleDescription('Enter a phone number like +216 20 123 456');
    expect(save).toHaveAccessibleDescription('Fix the highlighted details to save.');
    await user.clear(phone);
    await user.type(phone, '98 765 432');
    const city = within(form).getByLabelText('City (optional)');
    await user.clear(city);
    await user.type(city, 'La Marsa');
    await user.click(save);

    await waitFor(() =>
      expect(put).toMatchObject({ firstName: 'Amira', lastName: 'Trabelsi', phone: '+216 98 765 432', city: 'La Marsa', role: 'DONOR', bloodGroup: 'O-', email: 'amira.trabelsi@example.com' }),
    );
    expect(await screen.findByText('Details saved')).toBeInTheDocument();
    expect(screen.queryByTestId('personal-form')).not.toBeInTheDocument();
  });
});
