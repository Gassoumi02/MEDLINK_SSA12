import { getResponse, http, HttpResponse } from 'msw';
import { Welcome } from '@/auth/Welcome';
import { config } from '@/config';
import { API, publicNeeds } from '@/test/fixtures';
import { toast } from '@/ui';

/**
 * Dev only: /__gallery/welcome renders the welcome page without Keycloak (role choices toast instead of redirecting)
 * and answers the public needs summary in the page, so the live layer can be reviewed before the backend runs.
 *   ?live=on (default) · none (no open need) · error (503: falls back to the demo hospitals) · real (the real API)
 */
const mode = new URLSearchParams(window.location.search).get('live') ?? 'on';

const handlers = [
  http.get(`${API}/api/public/needs/summary`, () => {
    if (mode === 'error') return HttpResponse.json({ title: 'Unavailable', status: 503 }, { status: 503 });
    if (mode === 'none') return HttpResponse.json({ updatedAt: new Date().toISOString(), openNeeds: 0, byBloodGroup: {}, hospitals: [] });
    return HttpResponse.json({ ...publicNeeds, updatedAt: new Date().toISOString() });
  }),
];

if (mode !== 'real') {
  const realFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    if (!request.url.startsWith(config.apiUrl)) return realFetch(input, init);
    return (await getResponse(handlers, request)) ?? realFetch(input, init);
  };
}

export default function WelcomePreview() {
  return <Welcome onRegister={(role) => toast.info(`Register as ${role}`)} onLogin={() => toast.info('Sign in')} />;
}
