import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { API } from '@/test/fixtures';
import type { PulseFocus, LiveHospital } from '@/brand/pulse-engine';
import { GROUP_KEY, Welcome } from './Welcome';

// jsdom has no canvas: the decorative map is covered by its own engine test. This stand-in records what the page asks of it.
const map = vi.hoisted(() => ({ props: [] as Array<{ focus?: PulseFocus | null; liveHospitals?: readonly LiveHospital[] | null }> }));
vi.mock('@/brand/PulseMap', () => ({
  PulseMap: (p: { focus?: PulseFocus | null; liveHospitals?: readonly LiveHospital[] | null }) => {
    map.props.push(p);
    return <canvas aria-hidden="true" data-testid="pulse-map" />;
  },
}));
// The story (act 2) is its own module with its own tests.
vi.mock('@/brand/journey/JourneyStory', () => ({
  JourneyStory: ({ id }: { id?: string }) => (
    <section id={id} aria-label="The journey of one bag" data-testid="journey" />
  ),
}));

const lastMap = () => map.props[map.props.length - 1]!;
const renderWelcome = (onRegister = vi.fn(), onLogin = vi.fn()) => {
  render(<Welcome onRegister={onRegister} onLogin={onLogin} />);
  return { onRegister, onLogin };
};
const answer = () => screen.getByTestId('blood-answer');

describe('Welcome', () => {
  afterEach(() => {
    map.props = [];
    vi.restoreAllMocks();
  });

  it('offers sign-up as donor, hospital or pharmacy, and sign in', async () => {
    const { onRegister, onLogin } = renderWelcome();

    expect(screen.getByRole('heading', { level: 1, name: /give blood where it counts/i })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();

    const join = screen.getByRole('region', { name: 'Join MediLink as' });
    const choices = within(join).getAllByRole('button');
    expect(choices.map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual([
      'DonorGet an alert when a hospital near you needs your blood group.',
      'HospitalPublish blood needs and reach compatible donors nearby.',
      'PharmacyTrack your stock and share surplus medicines with hospitals.',
      'Sign in',
    ]);
    // Each choice is named by its role and described by what the role does.
    expect(within(join).getByRole('button', { name: 'Hospital' })).toHaveAccessibleDescription('Publish blood needs and reach compatible donors nearby.');

    await userEvent.click(within(join).getByRole('button', { name: 'Donor' }));
    expect(onRegister).toHaveBeenLastCalledWith('donor');
    await userEvent.click(within(join).getByRole('button', { name: 'Hospital' }));
    expect(onRegister).toHaveBeenLastCalledWith('hospital');
    await userEvent.click(within(join).getByRole('button', { name: 'Pharmacy' }));
    expect(onRegister).toHaveBeenLastCalledWith('pharmacy');

    await userEvent.click(within(join).getByRole('button', { name: /sign in/i }));
    expect(onLogin).toHaveBeenCalledOnce();
    expect(screen.getByText('Admins sign in with the account MediLink gave them.')).toBeInTheDocument();
  });

  it('has a skip link, and a top bar with "How it works" and Sign in', async () => {
    const { onLogin } = renderWelcome();
    const skip = screen.getByRole('link', { name: 'Skip to the blood group question' });
    expect(skip).toHaveAttribute('href', '#blood-group');
    // The skip link is the first thing a keyboard reaches.
    await userEvent.tab();
    expect(skip).toHaveFocus();

    const bar = screen.getByRole('banner');
    expect(within(bar).getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '#how-it-works');
    // Two Sign in buttons, each in its own landmark: the top bar and act 3. Both sign in.
    expect(screen.getAllByRole('button', { name: 'Sign in' })).toHaveLength(2);
    await userEvent.click(within(bar).getByRole('button', { name: 'Sign in' }));
    await userEvent.click(within(screen.getByRole('region', { name: 'Join MediLink as' })).getByRole('button', { name: 'Sign in' }));
    expect(onLogin).toHaveBeenCalledTimes(2);
    expect(await screen.findByTestId('journey')).toHaveAttribute('id', 'how-it-works');
    expect(screen.getByTestId('pulse-map').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('asks for the blood group with a keyboard radio group, and announces the answer', async () => {
    renderWelcome();
    const group = screen.getByRole('radiogroup', { name: 'What’s your blood group?' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual(['A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−']);
    expect(radios.every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);
    // One tab stop: the first tile while nothing is chosen.
    expect(radios.filter((r) => r.tabIndex === 0)).toEqual([radios[0]]);
    expect(answer()).toHaveAttribute('aria-live', 'polite');
    expect(answer()).toBeEmptyDOMElement();

    radios[0]!.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'A negative' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'A negative' })).toHaveFocus();
    expect(answer()).toHaveTextContent('A− can give to A+, A−, AB+ and AB−, and receive from A− and O−.');

    await userEvent.keyboard('{End}');
    expect(screen.getByRole('radio', { name: 'O negative' })).toHaveAttribute('aria-checked', 'true');
    expect(answer()).toHaveTextContent('O− can give to all 8 blood groups. Hospitals call on you first.');
    await userEvent.keyboard('{ArrowDown}'); // wraps round
    expect(screen.getByRole('radio', { name: 'A positive' })).toHaveFocus();
    await userEvent.keyboard('{ArrowUp}{Home}');
    expect(screen.getByRole('radio', { name: 'A positive' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'AB positive' }));
    expect(answer()).toHaveTextContent('AB+ can give only to AB+, and you can receive from every group.');
    expect(screen.getAllByRole('radio').filter((r) => r.tabIndex === 0)).toEqual([screen.getByRole('radio', { name: 'AB positive' })]);
  });

  it('makes the map answer: focus on the group with You at Tunis centre, and live hospitals', async () => {
    renderWelcome();
    expect(lastMap().focus).toBeNull();
    await waitFor(() => expect(lastMap().liveHospitals?.map((h) => h.name)).toContain('Hôpital Charles Nicolle'));
    await userEvent.click(screen.getByRole('radio', { name: 'O negative' }));
    expect(lastMap().focus).toEqual({ bloodGroup: 'O-', you: { lat: 36.8065, lng: 10.1815 } });
    await userEvent.click(screen.getByRole('button', { name: 'I don’t know' }));
    expect(lastMap().focus).toBeNull();
  });

  it('says how many hospitals near Tunis need blood you can give, with a Live dot', async () => {
    renderWelcome();
    await userEvent.click(screen.getByRole('radio', { name: 'O negative' }));
    expect(await within(answer()).findByText('Right now, 2 hospitals near Tunis need blood you can give.')).toBeInTheDocument();
    expect(within(answer()).getByTestId('live-dot')).toHaveTextContent('Live');
    await userEvent.click(screen.getByRole('radio', { name: 'AB positive' }));
    expect(answer()).toHaveTextContent('No open need for your group right now. We’ll alert you when there is.');
  });

  it('says so when no need is open', async () => {
    server.use(http.get(`${API}/api/public/needs/summary`, () => HttpResponse.json({ updatedAt: '2026-11-29T08:00:00Z', openNeeds: 0, byBloodGroup: {}, hospitals: [] })));
    renderWelcome();
    await waitFor(() => expect(lastMap().liveHospitals).toEqual([]));
    await userEvent.click(screen.getByRole('radio', { name: 'O negative' }));
    expect(answer()).toHaveTextContent('No open need for your group right now. We’ll alert you when there is.');
    expect(screen.getByTestId('live-dot')).toBeInTheDocument();
  });

  it('falls back to the demo hospitals without a word when the summary fails', async () => {
    let asked = 0;
    server.use(
      http.get(`${API}/api/public/needs/summary`, () => {
        asked++;
        return HttpResponse.json({ title: 'Unavailable', status: 503 }, { status: 503 });
      }),
    );
    renderWelcome();
    await waitFor(() => expect(asked).toBe(1));
    await userEvent.click(screen.getByRole('radio', { name: 'O negative' }));
    expect(answer()).toHaveTextContent('O− can give to all 8 blood groups. Hospitals call on you first.');
    expect(screen.queryByTestId('live-line')).toBeNull();
    expect(screen.queryByTestId('live-dot')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(lastMap().liveHospitals).toBeNull();
  });

  it('offers "Become a donor" once a group is chosen', async () => {
    const { onRegister } = renderWelcome();
    expect(screen.queryByRole('button', { name: 'Become a donor' })).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'B positive' }));
    await userEvent.click(screen.getByRole('button', { name: 'Become a donor' }));
    expect(onRegister).toHaveBeenCalledWith('donor');
  });

  it('explains where to find your group behind "I don’t know"', async () => {
    renderWelcome();
    await userEvent.click(screen.getByRole('radio', { name: 'O positive' }));
    const idk = screen.getByRole('button', { name: 'I don’t know' });
    expect(idk).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(idk);
    expect(idk).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/donor card, a past blood test or your health booklet/)).toBeVisible();
    // Not knowing clears the choice.
    expect(screen.getAllByRole('radio').some((r) => r.getAttribute('aria-checked') === 'true')).toBe(false);
    await userEvent.click(screen.getByRole('radio', { name: 'A positive' }));
    expect(idk).toHaveAttribute('aria-expanded', 'false');
  });

  it('remembers the group for the visit, and survives blocked storage', async () => {
    const first = render(<Welcome onRegister={vi.fn()} onLogin={vi.fn()} />);
    await userEvent.click(screen.getByRole('radio', { name: 'B negative' }));
    expect(window.sessionStorage.getItem(GROUP_KEY)).toBe('B-');
    first.unmount();
    render(<Welcome onRegister={vi.fn()} onLogin={vi.fn()} />);
    expect(screen.getByRole('radio', { name: 'B negative' })).toHaveAttribute('aria-checked', 'true');
  });

  it('still works when sessionStorage throws', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    renderWelcome();
    await userEvent.click(screen.getByRole('radio', { name: 'O negative' }));
    expect(screen.getByRole('radio', { name: 'O negative' })).toHaveAttribute('aria-checked', 'true');
  });

  it('uses the device location only after "Use my location"', async () => {
    const getCurrentPosition = vi.fn((ok: PositionCallback) =>
      ok({ coords: { latitude: 36.853, longitude: 10.195 } } as GeolocationPosition),
    );
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition } });
    renderWelcome();
    await userEvent.click(screen.getByRole('radio', { name: 'A positive' }));
    expect(getCurrentPosition).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    expect(getCurrentPosition).toHaveBeenCalledOnce();
    expect(lastMap().focus).toEqual({ bloodGroup: 'A+', you: { lat: 36.853, lng: 10.195 } });
    expect(await within(answer()).findByText('Right now, 1 hospital near you needs blood you can give.')).toBeInTheDocument();
    // @ts-expect-error test cleanup
    delete navigator.geolocation;
  });

  it('keeps Tunis centre when the location is refused', async () => {
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError) },
    });
    renderWelcome();
    await userEvent.click(screen.getByRole('radio', { name: 'A positive' }));
    await userEvent.click(screen.getByRole('button', { name: 'Use my location' }));
    expect(screen.getByRole('status')).toHaveTextContent('Location is off, so the map uses Tunis centre.');
    expect(lastMap().focus?.you).toEqual({ lat: 36.8065, lng: 10.1815 });
    // @ts-expect-error test cleanup
    delete navigator.geolocation;
  });
});
