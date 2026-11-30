import { http, HttpResponse } from 'msw';
import {
  API,
  alert,
  alert2,
  appointment,
  bloodRequest,
  donor,
  donorsById,
  eligible,
  health,
  hospitalStock,
  paracetamolSurplus,
  pendingHospital,
  pendingPharmacy,
  publicNeeds,
  slotsFor,
} from './fixtures';

const notFound = (detail: string) => HttpResponse.json({ title: 'Not found', status: 404, detail }, { status: 404 });

/** Default happy-path API (browser-safe: also used by the dev-only /__gallery/app preview). Override per test with `server.use(...)`. */
export const handlers = [
  http.get(`${API}/api/users/me`, () => HttpResponse.json(donor)),
  http.get(`${API}/api/users/sites/:id/exists`, ({ params }) =>
    HttpResponse.json({
      id: Number(params.id),
      exists: true,
      role: 'HOSPITAL',
      siteName: params.id === '2' ? 'Hôpital Charles Nicolle' : 'Hôpital Abderrahmen Mami',
      latitude: 36.8024,
      longitude: 10.1625,
    }),
  ),
  // Role sign-up and verification (user-service, ROLE-SIGNUP-SPEC).
  http.get(`${API}/api/users/pending`, () => HttpResponse.json([pendingHospital, pendingPharmacy])),
  http.post(`${API}/api/users/registrations`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    const site = body.role === 'HOSPITAL' || body.role === 'PHARMACY';
    return HttpResponse.json(
      { ...(site ? pendingHospital : donor), id: 30, keycloakId: 'new', createdAt: new Date().toISOString(), ...body, status: site ? 'PENDING_VERIFICATION' : 'ACTIVE' },
      { status: 201 },
    );
  }),
  http.post(`${API}/api/users/:id/approve`, ({ params }) => {
    const u = [pendingHospital, pendingPharmacy].find((x) => x.id === Number(params.id)) ?? pendingHospital;
    return HttpResponse.json({ ...u, status: 'ACTIVE', verifiedAt: new Date().toISOString(), verifiedBy: 'admin' });
  }),
  http.post(`${API}/api/users/:id/reject`, async ({ params, request }) => {
    const { reason } = (await request.json()) as { reason: string };
    const u = [pendingHospital, pendingPharmacy].find((x) => x.id === Number(params.id)) ?? pendingHospital;
    return HttpResponse.json({ ...u, status: 'REJECTED', rejectionReason: reason });
  }),
  http.get(`${API}/api/users/:id`, ({ params }) => {
    const u = donorsById[Number(params.id)];
    return u ? HttpResponse.json(u) : notFound(`User ${params.id} not found`);
  }),
  http.get(`${API}/api/users`, () => HttpResponse.json(Object.values(donorsById))),
  http.get(`${API}/api/donations/donor/:id/eligibility`, () => HttpResponse.json(eligible)),
  http.get(`${API}/api/donations/donor/:id`, () => HttpResponse.json([])),
  http.get(`${API}/api/donations/site/:id`, () => HttpResponse.json([])),
  http.get(`${API}/api/matching/donor/:id/alerts`, () => HttpResponse.json([alert, alert2])),
  http.patch(`${API}/api/matching/donor/:id/alerts/:alertId/read`, () => HttpResponse.json({ ...alert, read: true })),
  http.get(`${API}/api/matching/:requestId/donors`, ({ params }) => notFound(`No match result for request ${params.requestId}`)),
  http.get(`${API}/api/requests/urgent`, () => HttpResponse.json([bloodRequest])),
  http.get(`${API}/api/requests/site/:siteId`, () => HttpResponse.json([bloodRequest])),
  http.get(`${API}/api/requests/:id`, () => HttpResponse.json(bloodRequest)),
  http.get(`${API}/api/appointments/donor/:id`, () => HttpResponse.json([])),
  http.get(`${API}/api/appointments/site/:siteId/slots`, ({ request }) => {
    const date = new URL(request.url).searchParams.get('date')!;
    return HttpResponse.json(slotsFor(date));
  }),
  http.get(`${API}/api/appointments/site/:siteId`, () => HttpResponse.json([])),
  http.post(`${API}/api/appointments`, async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>;
    return HttpResponse.json(appointment({ ...body, id: 42 }), { status: 201 });
  }),
  http.get(`${API}/api/stocks/site/:siteId`, () => HttpResponse.json(hospitalStock)),
  http.get(`${API}/api/stocks/surplus`, () => HttpResponse.json([paracetamolSurplus])),
  http.get(`${API}/api/platform/health`, () => HttpResponse.json(health)),
  // Public, no token: the welcome page's live layer.
  http.get(`${API}/api/public/needs/summary`, () => HttpResponse.json(publicNeeds)),
];

