import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { addDays, format } from 'date-fns';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderApp } from '@/test/render';
import { API, appointment, bloodRequest, hospitalUser, matchResult, today } from '@/test/fixtures';
import type { Appointment, BloodRequest } from '@/api/types';

const asHospital = () => server.use(http.get(`${API}/api/users/me`, () => HttpResponse.json(hospitalUser)));
const todays = (over: Partial<Appointment> = {}) =>
  appointment({ id: 12, slotStart: `${today()}T09:00:00`, slotEnd: `${today()}T09:30:00`, ...over });

describe('Hospital dashboard', () => {
  it('shows the stat tiles, the urgent needs and today’s appointments', async () => {
    asHospital();
    server.use(
      http.get(`${API}/api/appointments/site/2`, () => HttpResponse.json([todays()])),
      http.get(`${API}/api/donations/site/2`, () =>
        HttpResponse.json([
          { id: 'd1', donorId: 5, siteId: 2, requestId: null, appointmentId: null, bloodGroup: 'O-', quantity: 2, donatedAt: new Date().toISOString(), stockUpdated: true, stockRetries: 0, notes: null, createdAt: new Date().toISOString() },
        ]),
      ),
    );
    const { router } = renderApp('/', { roles: ['hospital'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/hospital'));
    expect(await screen.findByRole('heading', { name: 'Today', level: 1 })).toBeInTheDocument();
    const needs = await screen.findByRole('list', { name: 'Urgent needs' });
    expect(within(needs).getByText('4 units of O−')).toBeInTheDocument();
    const appts = await screen.findByRole('list', { name: 'Today’s appointments' });
    expect(await within(appts).findByText('Amira Trabelsi')).toBeInTheDocument();
    expect(within(appts).getByText('09:00')).toBeInTheDocument();
    // O− stock is 2, below the low-stock threshold.
    expect(await screen.findByText('Low')).toBeInTheDocument();
  });
});

describe('Hospital needs', () => {
  it('publishes a need with the exact POST body and opens it', async () => {
    asHospital();
    let posted: unknown;
    const created: BloodRequest = { ...bloodRequest, id: 'new-need', bloodGroup: 'A+', quantity: 3, urgency: 'CRITICAL', notes: 'Bloc opératoire' };
    server.use(
      http.post(`${API}/api/requests`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json(created, { status: 201 });
      }),
      http.get(`${API}/api/requests/new-need`, () => HttpResponse.json(created)),
    );
    const user = userEvent.setup();
    const { router } = renderApp('/hospital/needs', { roles: ['hospital'] });

    expect(await screen.findByRole('list', { name: 'Needs' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'New need' }));
    const sheet = await screen.findByRole('dialog', { name: 'New need' });

    // A blood group is required.
    await user.click(within(sheet).getByRole('button', { name: 'Publish need' }));
    expect(within(sheet).getByRole('alert')).toHaveTextContent('Choose the blood group you need.');

    await user.click(within(sheet).getByRole('radio', { name: 'A+' }));
    await user.click(within(sheet).getByRole('button', { name: 'Increase Quantity' }));
    await user.click(within(sheet).getByRole('tab', { name: 'Critical' }));
    await user.type(within(sheet).getByLabelText('Notes (optional)'), 'Bloc opératoire');
    await user.click(within(sheet).getByRole('button', { name: 'Publish need' }));

    await waitFor(() => expect(posted).toEqual({ siteId: 2, bloodGroup: 'A+', quantity: 3, urgency: 'CRITICAL', notes: 'Bloc opératoire' }));
    expect(await screen.findByText('Need published')).toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/hospital/needs/new-need'));
  });
  it('shows the Time select only once a needed-by date is picked, and sends that time', async () => {
    asHospital();
    let posted: Record<string, unknown> | undefined;
    server.use(
      http.post(`${API}/api/requests`, async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...bloodRequest, id: 'timed' }, { status: 201 });
      }),
      http.get(`${API}/api/requests/timed`, () => HttpResponse.json({ ...bloodRequest, id: 'timed' })),
    );
    const user = userEvent.setup();
    renderApp('/hospital/needs', { roles: ['hospital'] });
    await user.click(await screen.findByRole('button', { name: 'New need' }));
    const sheet = await screen.findByRole('dialog', { name: 'New need' });
    expect(within(sheet).queryByLabelText('Time')).not.toBeInTheDocument();

    await user.click(within(sheet).getByRole('button', { name: /Needed by \(optional\)/ }));
    const picker = await screen.findByRole('dialog', { name: 'Needed by (optional)' });
    const tomorrowDate = addDays(new Date(), 1);
    await user.click(within(picker).getByRole('button', { name: format(tomorrowDate, 'EEEE d MMMM yyyy') }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Needed by (optional)' })).not.toBeInTheDocument());

    const time = within(sheet).getByLabelText('Time');
    await user.selectOptions(time, '14:00');
    await user.click(within(sheet).getByRole('radio', { name: 'O-' }));
    await user.click(within(sheet).getByRole('button', { name: 'Publish need' }));
    await waitFor(() => expect(posted?.neededBy).toBe(new Date(`${format(tomorrowDate, 'yyyy-MM-dd')}T14:00`).toISOString()));
  });


  it('filters by status and verifies a TO_VERIFY need', async () => {
    asHospital();
    let verified = false;
    const pending: BloodRequest = { ...bloodRequest, id: 'to-verify', status: 'TO_VERIFY', latitude: null, longitude: null, urgency: 'HIGH' };
    server.use(
      http.get(`${API}/api/requests/site/2`, () => HttpResponse.json(verified ? [bloodRequest, { ...pending, status: 'OPEN' }] : [bloodRequest, pending])),
      http.post(`${API}/api/requests/to-verify/verify`, () => {
        verified = true;
        return HttpResponse.json({ ...pending, status: 'OPEN' });
      }),
    );
    const user = userEvent.setup();
    renderApp('/hospital/needs', { roles: ['hospital'] });

    expect(await screen.findByText('1 need waits for verification.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'To verify (1)' }));
    const rows = await screen.findAllByTestId('need-row');
    expect(rows).toHaveLength(1);
    await user.click(within(rows[0]!).getByRole('button', { name: 'Verify the O- need' }));
    await waitFor(() => expect(verified).toBe(true));
    expect(await screen.findByText('Need verified. You can find donors now.')).toBeInTheDocument();
  });
});

describe('Hospital need detail', () => {
  it('runs matching and shows the ranked donors on the list and the map', async () => {
    asHospital();
    let ran = false;
    server.use(
      http.post(`${API}/api/matching/demo-o-neg-charles-nicolle`, ({ request }) => {
        ran = new URL(request.url).searchParams.get('limit') === '10';
        return HttpResponse.json(matchResult);
      }),
    );
    const user = userEvent.setup();
    renderApp('/hospital/needs/demo-o-neg-charles-nicolle', { roles: ['hospital'] });

    expect(await screen.findByRole('heading', { name: '4 units of O−', level: 1 })).toBeInTheDocument();
    expect(await screen.findByText('No donors matched yet')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Find donors' }));

    const ranked = await screen.findByRole('list', { name: 'Ranked donors' });
    const rows = within(ranked).getAllByTestId('ranked-donor');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^1Amira TrabelsiTunis.*1\.8 km$/),
      expect.stringMatching(/^2Sarra MejriBen Arous.*7\.7 km$/),
      expect.stringMatching(/^3Sami BouaziziSousse.*116 km$/),
    ]);
    expect(ran).toBe(true);
    expect(await screen.findByText('3 alerts sent')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('map')).toHaveTextContent('Hôpital Charles Nicolle, 1. Amira Trabelsi, 2. Sarra Mejri, 3. Sami Bouazizi'));
    expect(screen.getByRole('button', { name: 'Find donors again' })).toBeInTheDocument();
  });

  it('shows the warning banner when the donation service is down', async () => {
    asHospital();
    server.use(
      http.post(`${API}/api/matching/:id`, () =>
        HttpResponse.json({ ...matchResult, donors: [], alertsSent: 0, warning: 'Donation service unavailable: no donor proposed until it is back' }),
      ),
    );
    const user = userEvent.setup();
    renderApp('/hospital/needs/demo-o-neg-charles-nicolle', { roles: ['hospital'] });
    await user.click((await screen.findAllByRole('button', { name: 'Find donors' }))[0]!);
    const banner = await screen.findByText('Donation service unavailable: no donor proposed until it is back');
    expect(banner.closest('[role="alert"]')).toHaveTextContent('No donor proposed');
    expect(screen.getByText('No compatible donor available')).toBeInTheDocument();
  });

  it('shows the stored result without running matching again', async () => {
    asHospital();
    server.use(http.get(`${API}/api/matching/demo-o-neg-charles-nicolle/donors`, () => HttpResponse.json(matchResult)));
    renderApp('/hospital/needs/demo-o-neg-charles-nicolle', { roles: ['hospital'] });
    expect(await screen.findAllByTestId('ranked-donor')).toHaveLength(3);
    expect(screen.getByText(/, 3 alerts sent$/)).toBeInTheDocument();
  });
  it('treats a never-matched need (404) as the empty state: one request, no error, no console.error', async () => {
    asHospital();
    let calls = 0;
    server.use(
      http.get(`${API}/api/matching/demo-o-neg-charles-nicolle/donors`, () => {
        calls += 1;
        return HttpResponse.json({ title: 'Not found', status: 404, detail: 'No match result' }, { status: 404 });
      }),
    );
    const spy = vi.spyOn(console, 'error');
    renderApp('/hospital/needs/demo-o-neg-charles-nicolle', { roles: ['hospital'] });
    expect(await screen.findByText('No donors matched yet')).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    expect(calls).toBe(1);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

});

describe('Hospital appointments', () => {
  const setup = (completeResponse: (body: unknown) => Appointment) => {
    asHospital();
    const calls: { body?: unknown } = {};
    server.use(
      http.get(`${API}/api/appointments/site/2`, ({ request }) => {
        expect(new URL(request.url).searchParams.get('date')).toBe(today());
        return HttpResponse.json([todays()]);
      }),
      http.patch(`${API}/api/appointments/12/complete`, async ({ request }) => {
        calls.body = await request.json();
        return HttpResponse.json(completeResponse(calls.body));
      }),
    );
    return calls;
  };

  it('completes with "record donation" on by default and shows "Donation recorded · stock updated"', async () => {
    const calls = setup(() => todays({ status: 'COMPLETED', donation: { recorded: true, donationId: 'd-1', stockUpdated: true } }));
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });

    const row = await screen.findByTestId('site-appointment');
    expect(await within(row).findByText('Amira Trabelsi')).toBeInTheDocument();
    await user.click(within(row).getByRole('button', { name: 'Complete' }));
    const sheet = await screen.findByRole('dialog', { name: 'Complete appointment' });
    expect(within(sheet).getByRole('switch', { name: 'Record donation' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(sheet).getByRole('button', { name: 'Increase Quantity' }));
    await user.click(within(sheet).getByRole('button', { name: 'Complete and record donation' }));

    const outcome = await screen.findByTestId('donation-outcome');
    expect(calls.body).toEqual({ recordDonation: true, quantity: 2 });
    expect(outcome).toHaveAttribute('data-recorded', 'true');
    expect(within(outcome).getByText('Donation recorded · stock updated')).toBeInTheDocument();
    expect(within(outcome).getByText('2 units of O− added to your stock.')).toBeInTheDocument();
  });

  it('shows the reason when the donation is not recorded', async () => {
    setup(() => todays({ status: 'COMPLETED', donation: { recorded: false, reason: 'Donor 5 is not eligible until 2026-12-29' } }));
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'Complete' }));
    await user.click(await screen.findByRole('button', { name: 'Complete and record donation' }));

    const outcome = await screen.findByTestId('donation-outcome');
    expect(outcome).toHaveAttribute('data-recorded', 'false');
    expect(within(outcome).getByText('Donation not recorded')).toBeInTheDocument();
    expect(within(outcome).getByText('Donor 5 is not eligible until 2026-12-29')).toBeInTheDocument();
  });
  it('shows an unavailability reason as-is, without claiming the stock is unchanged', async () => {
    setup(() => todays({ status: 'COMPLETED', donation: { recorded: false, reason: 'Donation service unavailable: the donation will be recorded when it is back' } }));
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'Complete' }));
    await user.click(await screen.findByRole('button', { name: 'Complete and record donation' }));
    const outcome = await screen.findByTestId('donation-outcome');
    expect(within(outcome).getByText('Donation service unavailable: the donation will be recorded when it is back')).toBeInTheDocument();
    expect(within(outcome).queryByText(/stock is unchanged/i)).not.toBeInTheDocument();
  });

  it('shows the reconciliation note under a recorded donation', async () => {
    setup(() => todays({ status: 'COMPLETED', donation: { recorded: true, donationId: 'd9', stockUpdated: true, note: 'Recorded after reconciliation.' } }));
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'Complete' }));
    await user.click(await screen.findByRole('button', { name: 'Complete and record donation' }));
    const outcome = await screen.findByTestId('donation-outcome');
    expect(outcome).toHaveAttribute('data-recorded', 'true');
    expect(within(outcome).getByTestId('donation-note')).toHaveTextContent('Recorded after reconciliation.');
  });


  it('can complete without recording a donation', async () => {
    const calls = setup(() => todays({ status: 'COMPLETED' }));
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'Complete' }));
    await user.click(await screen.findByRole('switch', { name: 'Record donation' }));
    await user.click(screen.getByRole('button', { name: 'Complete appointment' }));
    expect(await screen.findByText('No donation was recorded.')).toBeInTheDocument();
    expect(calls.body).toEqual({ recordDonation: false, quantity: 1 });
  });

  it('marks a no-show after confirmation', async () => {
    asHospital();
    let noShow = false;
    server.use(
      http.get(`${API}/api/appointments/site/2`, () => HttpResponse.json([todays({ status: noShow ? 'NO_SHOW' : 'BOOKED' })])),
      http.patch(`${API}/api/appointments/12/no-show`, () => {
        noShow = true;
        return HttpResponse.json(todays({ status: 'NO_SHOW' }));
      }),
    );
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'No-show' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mark as no-show?' });
    expect(dialog).toHaveTextContent('didn’t come at 09:00');
    await user.click(within(dialog).getByRole('button', { name: 'Mark no-show' }));
    await waitFor(() => expect(noShow).toBe(true));
    expect(await screen.findByText('Marked as no-show')).toBeInTheDocument();
    expect(await within(screen.getByTestId('site-appointment')).findByText('No-show')).toBeInTheDocument();
  });
});

describe('Hospital stock', () => {
  it('shows 8 blood group tiles, out in red and low in orange, and the medicines table', async () => {
    asHospital();
    renderApp('/hospital/stock', { roles: ['hospital'] });
    const tiles = await screen.findAllByTestId('blood-tile');
    expect(tiles).toHaveLength(8);
    expect(screen.getByLabelText('O-: 2 units, low stock')).toHaveAttribute('data-low', 'true');
    expect(screen.getByLabelText('A+: 8 units')).toHaveAttribute('data-low', 'false');
    const out = tiles.filter((t) => t.dataset.level === 'out');
    expect(out.length).toBeGreaterThan(0);
    expect(within(out[0]!).getByText('Out')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Paracetamol 500mg')).toBeInTheDocument();
  });
});

describe('Role guard', () => {
  it('sends a donor away from /hospital', async () => {
    const { router } = renderApp('/hospital/needs', { roles: ['donor'] });
    await waitFor(() => expect(router.state.location.pathname).toBe('/donor'));
  });
});

describe('New need form', () => {
  it('explains each urgency, shows the compatible donors and a summary line, then posts exactly that', async () => {
    asHospital();
    let posted: unknown;
    server.use(
      http.post(`${API}/api/requests`, async ({ request }) => {
        posted = await request.json();
        return HttpResponse.json({ ...bloodRequest, id: 'n2' }, { status: 201 });
      }),
      http.get(`${API}/api/requests/n2`, () => HttpResponse.json({ ...bloodRequest, id: 'n2' })),
    );
    const user = userEvent.setup();
    renderApp('/hospital/needs', { roles: ['hospital'] });
    await user.click(await screen.findByRole('button', { name: 'New need' }));
    const sheet = await screen.findByRole('dialog', { name: 'New need' });

    // Grouped sections.
    for (const name of ['What', 'How urgent', 'When', 'Notes']) expect(within(sheet).getByRole('region', { name })).toBeInTheDocument();

    // Publish is blocked with a reason until a group is chosen.
    const publish = within(sheet).getByRole('button', { name: 'Publish need' });
    expect(publish).toHaveAttribute('aria-disabled', 'true');
    expect(publish).toHaveAccessibleDescription('Choose a blood group to publish.');

    // Arrow keys move through the 8 tiles like a radio group.
    const tiles = within(sheet).getAllByRole('radio');
    tiles[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(within(sheet).getByRole('radio', { name: 'A-' })).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{ArrowDown}{ArrowRight}{ArrowRight}');
    const oNeg = within(sheet).getByRole('radio', { name: 'O-' });
    expect(oNeg).toHaveAttribute('aria-checked', 'true');
    expect(oNeg).toHaveFocus();
    // "Compatible donors" instead of "Can receive from".
    expect(within(sheet).queryByRole('list', { name: 'Can receive from' })).not.toBeInTheDocument();
    expect(within(within(sheet).getByRole('list', { name: 'Compatible donors' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['O−']);
    expect(within(sheet).getByText('O negative selected. Compatible donors O negative only.')).toBeInTheDocument();

    expect(within(sheet).getByTestId('urgency-hint')).toHaveTextContent('Needed today or tomorrow, for surgery or an ongoing transfusion.');
    await user.click(within(sheet).getByRole('tab', { name: 'Critical' }));
    expect(within(sheet).getByTestId('urgency-hint')).toHaveTextContent('A life depends on it within hours.');

    expect(publish).not.toHaveAttribute('aria-disabled');
    expect(within(sheet).getByTestId('submit-summary')).toHaveTextContent('Publish need: 2 units of O−, critical, as soon as possible');
    expect(publish).toHaveAccessibleDescription('Publish need: 2 units of O−, critical, as soon as possible');
    await user.click(within(sheet).getByRole('button', { name: 'Decrease Quantity' }));
    expect(within(sheet).getByTestId('submit-summary')).toHaveTextContent('Publish need: 1 unit of O−, critical, as soon as possible');

    await user.click(publish);
    await waitFor(() => expect(posted).toEqual({ siteId: 2, bloodGroup: 'O-', quantity: 1, urgency: 'CRITICAL' }));
    expect(await screen.findByText('Need published')).toBeInTheDocument();
  });
});

describe('Complete appointment sheet', () => {
  it('summarises the donor, explains the switch, and ends on a clear outcome', async () => {
    asHospital();
    let body: unknown;
    server.use(
      http.get(`${API}/api/appointments/site/2`, () => HttpResponse.json([todays()])),
      http.patch(`${API}/api/appointments/12/complete`, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(todays({ status: 'COMPLETED', donation: { recorded: true, donationId: 'd-3', stockUpdated: false } }));
      }),
    );
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    const row = await screen.findByTestId('site-appointment');
    await within(row).findByText('Amira Trabelsi');
    await user.click(within(row).getByRole('button', { name: 'Complete' }));
    const sheet = await screen.findByRole('dialog', { name: 'Complete appointment' });

    const who = within(sheet).getByTestId('complete-donor');
    expect(who).toHaveTextContent('Amira Trabelsi');
    expect(who).toHaveTextContent('Today, 09:00 – 09:30');
    expect(within(who).getByLabelText('Blood group O-')).toBeInTheDocument();
    expect(within(sheet).getByRole('switch', { name: 'Record donation' })).toHaveAccessibleDescription('The units go into your blood stock.');
    expect(within(sheet).getByTestId('submit-summary')).toHaveTextContent('Records 1 unit of O− from Amira Trabelsi and adds it to your stock.');
    await user.click(within(sheet).getByRole('button', { name: 'Increase Quantity' }));
    await user.click(within(sheet).getByRole('button', { name: 'Increase Quantity' }));
    expect(within(sheet).getByTestId('submit-summary')).toHaveTextContent('Records 3 units of O−');
    await user.click(within(sheet).getByRole('button', { name: 'Complete and record donation' }));

    const outcome = await screen.findByTestId('donation-outcome');
    expect(body).toEqual({ recordDonation: true, quantity: 3 });
    expect(within(outcome).getByText('Donation recorded · stock update pending')).toBeInTheDocument();
    const receipt = within(outcome).getByTestId('outcome-receipt');
    expect(receipt).toHaveTextContent('DonorAmira Trabelsi');
    expect(receipt).toHaveTextContent('Recorded3 units of O−');
    expect(receipt).toHaveTextContent('StockPending');
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();
  });

  it('says plainly that nothing was recorded when the switch is off', async () => {
    asHospital();
    server.use(
      http.get(`${API}/api/appointments/site/2`, () => HttpResponse.json([todays()])),
      http.patch(`${API}/api/appointments/12/complete`, () => HttpResponse.json(todays({ status: 'COMPLETED' }))),
    );
    const user = userEvent.setup();
    renderApp('/hospital/appointments', { roles: ['hospital'] });
    await user.click(within(await screen.findByTestId('site-appointment')).getByRole('button', { name: 'Complete' }));
    const sheet = await screen.findByRole('dialog', { name: 'Complete appointment' });
    await user.click(within(sheet).getByRole('switch', { name: 'Record donation' }));
    await waitFor(() => expect(within(sheet).queryByRole('button', { name: 'Increase Quantity' })).not.toBeInTheDocument());
    expect(within(sheet).getByTestId('submit-summary')).toHaveTextContent('Marks the appointment completed. No donation is recorded.');
    await user.click(within(sheet).getByRole('button', { name: 'Complete appointment' }));
    const outcome = await screen.findByTestId('donation-outcome');
    expect(outcome).toHaveAttribute('data-recorded', 'none');
    expect(within(outcome).getByTestId('outcome-receipt')).toHaveTextContent('StockUnchanged');
  });
});
