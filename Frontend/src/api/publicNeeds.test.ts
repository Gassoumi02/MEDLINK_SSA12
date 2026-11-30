import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { API, publicNeeds } from '@/test/fixtures';
import { PUBLIC_NEEDS_POLL_MS, fetchPublicNeeds, parsePublicNeeds, usePublicNeeds } from './publicNeeds';

function setVisibility(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('public needs summary', () => {
  afterEach(() => {
    vi.useRealTimers();
    setVisibility('visible');
  });

  it('fetches without a token and keeps only well-formed needs', async () => {
    let auth: string | null = 'unset';
    server.use(
      http.get(`${API}/api/public/needs/summary`, ({ request }) => {
        auth = request.headers.get('authorization');
        return HttpResponse.json(publicNeeds);
      }),
    );
    const s = await fetchPublicNeeds();
    expect(auth).toBeNull();
    expect(s.hospitals.map((h) => h.siteName)).toEqual(['Hôpital Charles Nicolle', 'Hôpital Abderrahmen Mami', 'Hôpital Sahloul']);
    const cleaned = parsePublicNeeds({ hospitals: [{ siteName: 'X', latitude: 36.8, longitude: 10.1, needs: [{ bloodGroup: 'Z+' }, { bloodGroup: 'O-', units: 2 }] }, { siteName: 'No position' }] });
    expect(cleaned.hospitals).toHaveLength(1);
    expect(cleaned.hospitals[0]!.needs).toEqual([{ bloodGroup: 'O-', urgency: 'NORMAL', units: 2 }]);
    expect(() => parsePublicNeeds('<html>')).toThrow();
  });

  it('is live with a summary, and silently not live after an error', async () => {
    const { result } = renderHook(() => usePublicNeeds(60_000));
    await waitFor(() => expect(result.current.live).toBe(true));
    expect(result.current.summary?.openNeeds).toBe(4);

    server.use(http.get(`${API}/api/public/needs/summary`, () => HttpResponse.json({ status: 503 }, { status: 503 })));
    const errored = renderHook(() => usePublicNeeds(60_000));
    // Give the failed fetch time to settle: it must stay null, never throw or toast.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(errored.result.current).toEqual({ summary: null, live: false });
  });

  it('polls every 15 s while visible and pauses while the page is hidden', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const spy = vi.spyOn(globalThis, 'fetch');
    const calls = () => spy.mock.calls.filter(([u]) => String(u).endsWith('/api/public/needs/summary')).length;
    const { result } = renderHook(() => usePublicNeeds());
    await vi.waitFor(() => expect(result.current.live).toBe(true));
    expect(calls()).toBe(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUBLIC_NEEDS_POLL_MS);
    });
    await vi.waitFor(() => expect(calls()).toBe(2));

    act(() => setVisibility('hidden'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUBLIC_NEEDS_POLL_MS * 4);
    });
    expect(calls()).toBe(2);

    // Back on the page: refresh at once, then poll again.
    await act(async () => {
      setVisibility('visible');
      await vi.advanceTimersByTimeAsync(0);
    });
    await vi.waitFor(() => expect(calls()).toBe(3));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUBLIC_NEEDS_POLL_MS);
    });
    await vi.waitFor(() => expect(calls()).toBe(4));
    spy.mockRestore();
  });
});
