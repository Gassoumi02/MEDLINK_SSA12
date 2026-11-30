import { useQuery } from '@tanstack/react-query';
import { http } from './http';
import { qk } from './keys';
import type { Donation, DonationStats, Eligibility } from './types';

export const donationsApi = {
  eligibility: (donorId: number) => http.get<Eligibility>(`/api/donations/donor/${donorId}/eligibility`),
  byDonor: (donorId: number) => http.get<Donation[]>(`/api/donations/donor/${donorId}`),
  bySite: (siteId: number) => http.get<Donation[]>(`/api/donations/site/${siteId}`),
  stats: (siteId: number) => http.get<DonationStats>(`/api/donations/stats/site/${siteId}`),
  search: (q: { bloodGroup?: string; from?: string; to?: string; siteId?: number; donorId?: number; size?: number }) =>
    http.get<Donation[]>('/api/donations/search', q),
};

export const useEligibility = (donorId: number | undefined) =>
  useQuery({
    queryKey: qk.eligibility(donorId ?? 0),
    queryFn: () => donationsApi.eligibility(donorId!),
    enabled: donorId != null,
  });

export const useDonorDonations = (donorId: number | undefined) =>
  useQuery({
    queryKey: qk.donorDonations(donorId ?? 0),
    queryFn: () => donationsApi.byDonor(donorId!),
    enabled: donorId != null,
  });

export const useSiteDonations = (siteId: number | undefined) =>
  useQuery({
    queryKey: qk.siteDonations(siteId ?? 0),
    queryFn: () => donationsApi.bySite(siteId!),
    enabled: siteId != null,
  });

export const useDonationStats = (siteId: number | undefined) =>
  useQuery({
    queryKey: qk.donationStats(siteId ?? 0),
    queryFn: () => donationsApi.stats(siteId!),
    enabled: siteId != null,
  });
