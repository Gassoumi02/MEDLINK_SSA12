import { describe, expect, it } from 'vitest';
import { http as mswHttp, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { API } from '@/test/fixtures';
import { ApiError, buildUrl, configureHttp, http } from './http';
import { usersApi } from './users';

describe('http client', () => {
  it('builds gateway URLs and encodes "+" as %2B', () => {
    expect(buildUrl('/api/users/donors', { bloodGroups: ['O+', 'O-'], empty: '', none: undefined })).toBe(
      `${API}/api/users/donors?bloodGroups=O%2B%2CO-`,
    );
  });

  it('sends the bearer token', async () => {
    let auth: string | null = null;
    server.use(
      mswHttp.get(`${API}/api/users/me`, ({ request }) => {
        auth = request.headers.get('authorization');
        return HttpResponse.json({ id: 1 });
      }),
    );
    configureHttp({ getToken: async () => 'abc' });
    await usersApi.me();
    expect(auth).toBe('Bearer abc');
  });

  it('turns a ProblemDetail into an ApiError carrying the detail', async () => {
    server.use(
      mswHttp.post(`${API}/api/appointments`, () =>
        HttpResponse.json({ title: 'Slot full', status: 409, detail: 'Slot full' }, { status: 409 }),
      ),
    );
    const err = await http.post('/api/appointments', {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(409);
    expect((err as ApiError).userMessage).toBe('Slot full');
  });

  it('gives a plain sentence when there is no body', async () => {
    server.use(mswHttp.get(`${API}/api/requests/x`, () => new HttpResponse(null, { status: 502 })));
    const err = (await http.get('/api/requests/x').catch((e: unknown) => e)) as ApiError;
    expect(err.userMessage).toBe('The service is unavailable right now. Try again in a moment.');
  });

  it('reports a network failure as status 0', async () => {
    server.use(mswHttp.get(`${API}/api/requests/y`, () => HttpResponse.error()));
    const err = (await http.get('/api/requests/y').catch((e: unknown) => e)) as ApiError;
    expect(err.status).toBe(0);
  });
});
