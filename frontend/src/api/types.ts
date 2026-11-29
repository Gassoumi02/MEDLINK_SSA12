/** JSON shapes from the service READMEs (C:\Users\MSI\medlink-*\*-service\README.md). */

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

export type Role = 'DONOR' | 'HOSPITAL' | 'PHARMACY' | 'ADMIN';
export type Urgency = 'CRITICAL' | 'HIGH' | 'NORMAL';
export type RequestStatus = 'OPEN' | 'TO_VERIFY' | 'FULFILLED' | 'CANCELLED';
export type AppointmentStatus = 'BOOKED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
export type StockType = 'BLOOD' | 'MEDICINE';

/** ISO-8601 instant, e.g. "2026-11-23T12:31:31.073Z" */
export type Instant = string;
/** Local wall-clock date-time (Africa/Tunis), e.g. "2026-11-24T08:00:00" */
export type LocalDateTime = string;
/** "yyyy-MM-dd" */
export type LocalDate = string;

// ---- User service ----
export interface User {
  id: number;
  keycloakId: string | null;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: Role;
  bloodGroup: BloodGroup | null;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  city: string | null;
  siteName: string | null;
  active: boolean;
  /** Hospitals and pharmacies start PENDING_VERIFICATION until an admin approves them. Absent on older services = ACTIVE. */
  status?: UserStatus;
  /** Official registration / licence number of a hospital or pharmacy. */
  licenseNumber?: string | null;
  rejectionReason?: string | null;
  verifiedAt?: Instant | null;
  verifiedBy?: string | null;
  createdAt: Instant;
  updatedAt: Instant;
}

export type UserStatus = 'ACTIVE' | 'PENDING_VERIFICATION' | 'REJECTED';

export interface UserInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string | null;
  role: Role;
  bloodGroup?: BloodGroup | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  city?: string | null;
  siteName?: string | null;
}

/** POST /api/users/registrations: once per account. DONOR is active at once; HOSPITAL / PHARMACY wait for an admin. */
export interface RegistrationInput extends UserInput {
  role: 'DONOR' | 'HOSPITAL' | 'PHARMACY';
  licenseNumber?: string | null;
}

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface SiteCheck {
  id: number;
  exists: boolean;
  role: Role | null;
  siteName: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface DonorSummary {
  id: number;
  firstName: string;
  lastName: string;
  bloodGroup: BloodGroup;
  latitude: number;
  longitude: number;
  city: string | null;
}

// ---- Request service ----
export interface BloodRequest {
  id: string;
  siteId: number;
  siteName: string | null;
  latitude: number | null;
  longitude: number | null;
  bloodGroup: BloodGroup;
  quantity: number;
  urgency: Urgency;
  status: RequestStatus;
  notes: string | null;
  neededBy: Instant | null;
  createdAt: Instant;
  updatedAt: Instant;
}

export interface BloodRequestInput {
  siteId: number;
  bloodGroup: BloodGroup;
  quantity: number;
  urgency: Urgency;
  notes?: string;
  neededBy?: Instant;
}

// ---- Matching service ----
export interface MatchedDonor {
  donorId: number;
  firstName: string;
  lastName: string;
  bloodGroup: BloodGroup;
  city: string | null;
  distanceKm: number;
}

export interface MatchResult {
  requestId: string;
  bloodGroup: BloodGroup;
  compatibleGroups: BloodGroup[];
  donors: MatchedDonor[];
  alertsSent: number;
  warning: string | null;
  matchedAt: Instant;
}

export interface Alert {
  id: string;
  requestId: string;
  donorId: number;
  siteId: number;
  siteName: string | null;
  bloodGroup: BloodGroup;
  urgency: Urgency;
  distanceKm: number;
  createdAt: Instant;
  read: boolean;
}

// ---- Appointment service ----
export interface Appointment {
  id: number;
  donorId: number;
  requestId: string;
  siteId: number;
  slotStart: LocalDateTime;
  slotEnd: LocalDateTime;
  status: AppointmentStatus;
  notes: string | null;
  createdAt: Instant;
  updatedAt: Instant;
  /** `note`: extra context from the donation service, e.g. after a reconciliation. */
  donation?: { recorded: boolean; donationId?: string; stockUpdated?: boolean; reason?: string; note?: string };
}

export interface AppointmentInput {
  donorId: number;
  requestId: string;
  siteId: number;
  slotStart: LocalDateTime;
  notes?: string;
}

export interface Slot {
  start: LocalDateTime;
  end: LocalDateTime;
  remaining: number;
}

// ---- Donation service ----
export interface Donation {
  id: string;
  donorId: number;
  siteId: number;
  requestId: string | null;
  appointmentId: number | null;
  bloodGroup: BloodGroup;
  quantity: number;
  donatedAt: Instant;
  stockUpdated: boolean;
  stockRetries: number;
  notes: string | null;
  createdAt: Instant;
}

export interface Eligibility {
  donorId: number;
  eligible: boolean;
  lastDonationDate: LocalDate | null;
  nextEligibleDate: LocalDate | null;
}

export interface DonationStats {
  siteId: number;
  total: number;
  byBloodGroup: Record<BloodGroup, number>;
}

// ---- Stock service ----
export interface StockItem {
  id: string;
  siteId: number;
  siteName: string | null;
  type: StockType;
  bloodGroup: BloodGroup | null;
  medicineName: string | null;
  quantity: number;
  unit: string;
  surplus: boolean;
  expiresAt: LocalDate | null;
  updatedAt: Instant;
}

export interface SiteStock {
  siteId: number;
  siteName: string | null;
  items: StockItem[];
}

export interface SurplusInput {
  siteId: number;
  siteName?: string;
  type: StockType;
  bloodGroup?: BloodGroup;
  medicineName?: string;
  quantity: number;
  unit?: string;
  expiresAt?: LocalDate;
}

// ---- Gateway ----
export interface ServiceHealth {
  service: string;
  status: 'UP' | 'DOWN' | string;
  instances: number;
}

/** RFC 7807 body returned by every service. */
export interface ProblemDetail {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  errors?: Record<string, string>;
  [key: string]: unknown;
}
