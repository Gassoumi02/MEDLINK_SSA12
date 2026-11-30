import { addDays, format } from 'date-fns';
import type { Alert, Appointment, BloodRequest, Eligibility, MatchResult, ServiceHealth, SiteStock, Slot, StockItem, User } from '@/api/types';
import type { PublicNeedsSummary } from '@/api/publicNeeds';

export const API = 'http://localhost:8080';

export const donor: User = {
  id: 5,
  keycloakId: 'donor',
  firstName: 'Amira',
  lastName: 'Trabelsi',
  email: 'amira.trabelsi@example.com',
  phone: '+216 20 000 000',
  role: 'DONOR',
  bloodGroup: 'O-',
  latitude: 36.8065,
  longitude: 10.1815,
  address: null,
  city: 'Tunis',
  siteName: null,
  active: true,
  createdAt: '2026-11-01T10:00:00Z',
  updatedAt: '2026-11-01T10:00:00Z',
};

export const alert: Alert = {
  id: 'alert-1',
  requestId: 'demo-o-neg-charles-nicolle',
  donorId: 5,
  siteId: 2,
  siteName: 'Hôpital Charles Nicolle',
  bloodGroup: 'O-',
  urgency: 'CRITICAL',
  distanceKm: 1.75,
  createdAt: new Date(Date.now() - 4 * 60_000).toISOString(),
  read: false,
};

export const alert2: Alert = {
  ...alert,
  id: 'alert-2',
  requestId: 'demo-a-pos-abderrahmen-mami',
  siteId: 3,
  siteName: 'Hôpital Abderrahmen Mami',
  bloodGroup: 'A+',
  urgency: 'NORMAL',
  distanceKm: 6.3,
  read: true,
};

export const bloodRequest: BloodRequest = {
  id: 'demo-o-neg-charles-nicolle',
  siteId: 2,
  siteName: 'Hôpital Charles Nicolle',
  latitude: 36.8024,
  longitude: 10.1625,
  bloodGroup: 'O-',
  quantity: 4,
  urgency: 'CRITICAL',
  status: 'OPEN',
  notes: 'Hémorragie post-partum',
  neededBy: null,
  createdAt: '2026-11-23T12:31:31.073Z',
  updatedAt: '2026-11-23T12:31:31.073Z',
};

export const eligible: Eligibility = { donorId: 5, eligible: true, lastDonationDate: null, nextEligibleDate: null };

export const notEligible = (): Eligibility => ({
  donorId: 5,
  eligible: false,
  lastDonationDate: format(addDays(new Date(), -20), 'yyyy-MM-dd'),
  nextEligibleDate: format(addDays(new Date(), 36), 'yyyy-MM-dd'),
});

export const tomorrow = () => format(addDays(new Date(), 1), 'yyyy-MM-dd');

export function slotsFor(date: string): Slot[] {
  const times = ['08:00', '08:30', '09:00', '09:30', '13:00', '13:30'];
  return times.map((t, i) => {
    const [h, m] = t.split(':').map(Number) as [number, number];
    const end = `${String(m === 30 ? h + 1 : h).padStart(2, '0')}:${m === 30 ? '00' : '30'}`;
    return { start: `${date}T${t}:00`, end: `${date}T${end}:00`, remaining: i === 1 ? 0 : 2 };
  });
}

export const appointment = (over: Partial<Appointment> = {}): Appointment => ({
  id: 1,
  donorId: 5,
  requestId: 'demo-o-neg-charles-nicolle',
  siteId: 2,
  slotStart: `${tomorrow()}T09:00:00`,
  slotEnd: `${tomorrow()}T09:30:00`,
  status: 'BOOKED',
  notes: null,
  createdAt: '2026-11-23T09:12:00Z',
  updatedAt: '2026-11-23T09:12:00Z',
  ...over,
});

// ---- Hospital, pharmacy and admin ----
export const today = () => format(new Date(), 'yyyy-MM-dd');

const siteUser = (over: Partial<User>): User => ({
  ...donor,
  bloodGroup: null,
  phone: '+216 71 000 000',
  city: 'Tunis',
  ...over,
});

export const hospitalUser: User = siteUser({
  id: 2,
  keycloakId: 'hospital',
  firstName: 'Service',
  lastName: 'Hématologie',
  email: 'contact@charlesnicolle.tn',
  role: 'HOSPITAL',
  latitude: 36.8024,
  longitude: 10.1625,
  siteName: 'Hôpital Charles Nicolle',
});

export const pharmacyUser: User = siteUser({
  id: 4,
  keycloakId: 'pharmacy',
  firstName: 'Pharmacie',
  lastName: 'Centrale',
  email: 'contact@pharmacie-centrale.tn',
  role: 'PHARMACY',
  latitude: 36.819,
  longitude: 10.1658,
  siteName: 'Pharmacie Centrale de Tunisie',
});

export const adminUser: User = siteUser({
  id: 1,
  keycloakId: 'admin',
  firstName: 'Admin',
  lastName: 'MediLink',
  email: 'admin@medilink.tn',
  role: 'ADMIN',
  latitude: null,
  longitude: null,
});

export const donorSarra: User = { ...donor, id: 7, keycloakId: null, firstName: 'Sarra', lastName: 'Mejri', email: 'sarra.mejri@example.com', city: 'Ben Arous', latitude: 36.7531, longitude: 10.2189 };
export const donorSami: User = { ...donor, id: 15, keycloakId: null, firstName: 'Sami', lastName: 'Bouazizi', email: 'sami.bouazizi@example.com', city: 'Sousse', latitude: 35.8256, longitude: 10.6084 };
export const donorsById: Record<number, User> = { 5: donor, 7: donorSarra, 15: donorSami, 2: hospitalUser, 4: pharmacyUser, 1: adminUser };

export const matchResult: MatchResult = {
  requestId: 'demo-o-neg-charles-nicolle',
  bloodGroup: 'O-',
  compatibleGroups: ['O-'],
  donors: [
    { donorId: 5, firstName: 'Amira', lastName: 'Trabelsi', bloodGroup: 'O-', city: 'Tunis', distanceKm: 1.75 },
    { donorId: 7, firstName: 'Sarra', lastName: 'Mejri', bloodGroup: 'O-', city: 'Ben Arous', distanceKm: 7.73 },
    { donorId: 15, firstName: 'Sami', lastName: 'Bouazizi', bloodGroup: 'O-', city: 'Sousse', distanceKm: 115.73 },
  ],
  alertsSent: 3,
  warning: null,
  matchedAt: new Date().toISOString(),
};

export const stockItem = (over: Partial<StockItem>): StockItem => ({
  id: 'item',
  siteId: 2,
  siteName: 'Hôpital Charles Nicolle',
  type: 'BLOOD',
  bloodGroup: 'O-',
  medicineName: null,
  quantity: 2,
  unit: 'units',
  surplus: false,
  expiresAt: null,
  updatedAt: '2026-11-23T12:43:50.353Z',
  ...over,
});

export const hospitalStock: SiteStock = {
  siteId: 2,
  siteName: 'Hôpital Charles Nicolle',
  items: [
    stockItem({ id: 'demo-2-blood-o-neg', bloodGroup: 'O-', quantity: 2 }),
    stockItem({ id: 'demo-2-blood-a-pos', bloodGroup: 'A+', quantity: 8 }),
    stockItem({ id: 'demo-2-blood-b-pos', bloodGroup: 'B+', quantity: 5 }),
    stockItem({ id: 'med-1', type: 'MEDICINE', bloodGroup: null, medicineName: 'Paracetamol 500mg', quantity: 40, unit: 'boxes', expiresAt: '2027-12-31' }),
  ],
};

export const paracetamolSurplus = stockItem({
  id: 'demo-4-medicine-paracetamol',
  siteId: 4,
  siteName: 'Pharmacie Centrale de Tunisie',
  type: 'MEDICINE',
  bloodGroup: null,
  medicineName: 'Paracetamol 500mg',
  quantity: 120,
  unit: 'boxes',
  surplus: true,
  expiresAt: '2028-05-23',
});

export const health: ServiceHealth[] = [
  'user-service',
  'request-service',
  'appointment-service',
  'stock-service',
  'donation-service',
  'matching-service',
].map((service) => ({ service, status: 'UP', instances: 1 }));

// ---- Role sign-up: sites waiting for verification ----
export const pendingHospital: User = siteUser({
  id: 21,
  keycloakId: 'newhospital',
  firstName: 'Leila',
  lastName: 'Gharbi',
  email: 'direction@clinique-elmenzah.tn',
  phone: '+216 71 234 567',
  role: 'HOSPITAL',
  latitude: 36.8389,
  longitude: 10.1658,
  address: '12 Rue du Lac Biwa, El Menzah 6',
  city: 'Ariana',
  siteName: 'Clinique El Menzah',
  status: 'PENDING_VERIFICATION',
  licenseNumber: 'MS-2019-0412',
  createdAt: '2026-11-25T09:15:00Z',
});

export const pendingPharmacy: User = siteUser({
  id: 22,
  keycloakId: 'newpharmacy',
  firstName: 'Karim',
  lastName: 'Jaziri',
  email: 'pharmacie.ennasr@example.tn',
  phone: '+216 70 555 210',
  role: 'PHARMACY',
  latitude: 36.8598,
  longitude: 10.1586,
  address: '5 Avenue Hédi Nouira, Ennasr 2',
  city: 'Ariana',
  siteName: 'Pharmacie Ennasr',
  status: 'PENDING_VERIFICATION',
  licenseNumber: 'OPT-2021-1187',
  createdAt: '2026-11-25T14:40:00Z',
});

export const rejectedHospital: User = {
  ...pendingHospital,
  status: 'REJECTED',
  rejectionReason: 'The registration number MS-2019-0412 belongs to another clinic. Send the number on your own licence.',
};

/** Public needs summary (request-service `GET /api/public/needs/summary`): two Tunis hospitals and Sousse. */
export const publicNeeds: PublicNeedsSummary = {
  updatedAt: '2026-11-29T08:12:00Z',
  openNeeds: 4,
  byBloodGroup: { 'O-': 2, 'A+': 1, 'B+': 1 },
  hospitals: [
    { siteName: 'Hôpital Charles Nicolle', latitude: 36.8024, longitude: 10.1625, needs: [{ bloodGroup: 'O-', urgency: 'CRITICAL', units: 4 }] },
    { siteName: 'Hôpital Abderrahmen Mami', latitude: 36.8625, longitude: 10.1956, needs: [{ bloodGroup: 'A+', urgency: 'HIGH', units: 2 }] },
    { siteName: 'Hôpital Sahloul', latitude: 35.8378, longitude: 10.595, needs: [{ bloodGroup: 'O-', urgency: 'NORMAL', units: 2 }, { bloodGroup: 'B+', urgency: 'NORMAL', units: 3 }] },
  ],
};
