import { useMemo } from 'react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { getResponse, http, HttpResponse } from 'msw';
import { appRoutes, routerFuture } from '@/app/routes';
import { StaticAuthProvider, type AppRole, type TokenProfile } from '@/auth';
import { config } from '@/config';
import { handlers } from '@/test/handlers';
import {
  API,
  adminUser,
  appointment,
  bloodRequest,
  donor,
  hospitalUser,
  pendingHospital,
  pendingPharmacy,
  pharmacyUser,
  rejectedHospital,
  stockItem,
  today,
} from '@/test/fixtures';

/**
 * Dev only: /__gallery/app?as=hospital&path=/hospital/needs renders the real routes signed in as a demo
 * user, with the API answered in the browser by the same handlers the tests use. It lets the forms be
 * reviewed (and screenshotted) without Keycloak or the services running.
 */
const params = new URLSearchParams(window.location.search);
type As =
  | 'donor'
  | 'newdonor'
  | 'hospital'
  | 'pharmacy'
  | 'admin'
  | 'newhospital'
  | 'newpharmacy'
  | 'pendinghospital'
  | 'pendingpharmacy'
  | 'rejectedhospital';
/** Sign-up identities: no profile yet (onboarding), waiting for verification, or turned down. */
const as = (params.get('as') ?? 'donor') as As;
const path = params.get('path') ?? '/';

const pad = (n: number) => String(n).padStart(2, '0');
const plus30 = (h: string) => {
  const [hh, mm] = h.split(':').map(Number) as [number, number];
  const t = hh * 60 + mm + 30;
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
};
const today9 = (h: string, id: number, donorId: number, status: 'BOOKED' | 'COMPLETED' = 'BOOKED') =>
  appointment({ id, donorId, slotStart: `${today()}T${h}:00`, slotEnd: `${today()}T${plus30(h)}:00`, status });

const overrides = [
  http.get(`${API}/api/users/me`, () => {
    if (as === 'newdonor' || as === 'newhospital' || as === 'newpharmacy')
      return HttpResponse.json({ title: 'Not found', status: 404, detail: 'No profile for this user' }, { status: 404 });
    const byAs: Partial<Record<As, object>> = {
      hospital: hospitalUser,
      pharmacy: pharmacyUser,
      admin: adminUser,
      pendinghospital: pendingHospital,
      pendingpharmacy: pendingPharmacy,
      rejectedhospital: rejectedHospital,
    };
    return HttpResponse.json(byAs[as] ?? donor);
  }),
  http.get(`${API}/api/appointments/site/:siteId`, () =>
    HttpResponse.json([today9('09:00', 12, 5), today9('10:00', 13, 7), today9('11:30', 14, 15, 'COMPLETED')]),
  ),
  http.get(`${API}/api/stocks/site/:siteId`, ({ params: p }) =>
    HttpResponse.json(
      p.siteId === '4'
        ? { siteId: 4, siteName: pharmacyUser.siteName, items: [stockItem({ id: 'p1', siteId: 4, type: 'MEDICINE', bloodGroup: null, medicineName: 'Amoxicillin 1g', quantity: 24, unit: 'boxes', surplus: true, expiresAt: '2027-03-31' })] }
        : { siteId: 2, siteName: hospitalUser.siteName, items: [stockItem({ id: 'o', bloodGroup: 'O-', quantity: 2 }), stockItem({ id: 'a', bloodGroup: 'A+', quantity: 8 })] },
    ),
  ),
  http.post(`${API}/api/users/registrations`, async ({ request }) =>
    HttpResponse.json({ ...donor, id: 16, ...((await request.json()) as object) }, { status: 201 }),
  ),
  http.put(`${API}/api/users/:id`, async ({ request }) => HttpResponse.json({ ...donor, ...((await request.json()) as object) })),
  http.post(`${API}/api/requests`, async ({ request }) => HttpResponse.json({ ...bloodRequest, ...((await request.json()) as object), id: 'preview' }, { status: 201 })),
  http.patch(`${API}/api/appointments/:id/complete`, async ({ request }) => {
    const body = (await request.json()) as { recordDonation: boolean };
    return HttpResponse.json(
      appointment({ id: 12, status: 'COMPLETED', ...(body.recordDonation ? { donation: { recorded: true, donationId: 'd-p', stockUpdated: true } } : {}) }),
    );
  }),
  http.post(`${API}/api/stocks/surplus`, async ({ request }) => HttpResponse.json(stockItem({ ...((await request.json()) as object), id: 'new' }), { status: 201 })),
];
const all = [...overrides, ...handlers];

// Answer API calls in the page; anything else (map tiles, fonts) goes to the network.
const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const request = new Request(input, init);
  if (!request.url.startsWith(config.apiUrl)) return realFetch(input, init);
  const res = await getResponse(all, request);
  return (
    res ??
    HttpResponse.json({ title: 'Not in preview', status: 404, detail: `${request.method} ${new URL(request.url).pathname} is not mocked` }, { status: 404 })
  );
};

const profiles: Record<As, { roles: AppRole[]; profile?: Partial<TokenProfile>; clientId?: string }> = {
  donor: { roles: ['donor'] },
  newdonor: { roles: ['donor'], profile: { sub: 'newdonor', username: 'newdonor', givenName: 'Yasmine', familyName: 'Ben Salah', email: 'yasmine.bensalah@example.com' } },
  hospital: { roles: ['hospital'], profile: { sub: 'hospital', username: 'hospital', givenName: 'Service', familyName: 'Hématologie', email: 'contact@charlesnicolle.tn' } },
  pharmacy: { roles: ['pharmacy'], profile: { sub: 'pharmacy', username: 'pharmacy', givenName: 'Pharmacie', familyName: 'Centrale', email: 'contact@pharmacie-centrale.tn' } },
  admin: { roles: ['admin'], profile: { sub: 'admin', username: 'admin', givenName: 'Admin', familyName: 'MediLink', email: 'admin@medilink.tn' } },
  newhospital: {
    roles: ['donor'],
    clientId: 'medilink-hospital',
    profile: { sub: 'newhospital', username: 'newhospital', givenName: 'Leila', familyName: 'Gharbi', email: 'direction@clinique-elmenzah.tn' },
  },
  newpharmacy: {
    roles: ['donor'],
    clientId: 'medilink-pharmacy',
    profile: { sub: 'newpharmacy', username: 'newpharmacy', givenName: 'Karim', familyName: 'Jaziri', email: 'pharmacie.ennasr@example.tn' },
  },
  pendinghospital: { roles: [], clientId: 'medilink-hospital', profile: { sub: 'newhospital', username: 'newhospital', givenName: 'Leila', familyName: 'Gharbi' } },
  pendingpharmacy: { roles: [], clientId: 'medilink-pharmacy', profile: { sub: 'newpharmacy', username: 'newpharmacy', givenName: 'Karim', familyName: 'Jaziri' } },
  rejectedhospital: { roles: [], clientId: 'medilink-hospital', profile: { sub: 'newhospital', username: 'newhospital', givenName: 'Leila', familyName: 'Gharbi' } },
};

export default function AppPreview() {
  const router = useMemo(() => createMemoryRouter(appRoutes, { initialEntries: [path], future: routerFuture }), []);
  const p = profiles[as];
  return (
    <StaticAuthProvider roles={p.roles} profile={p.profile} clientId={p.clientId}>
      <RouterProvider router={router} future={{ v7_startTransition: true }} />
    </StaticAuthProvider>
  );
}
