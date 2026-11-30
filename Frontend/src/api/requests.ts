import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from './http';
import { qk } from './keys';
import type { BloodRequest, BloodRequestInput, RequestStatus } from './types';

export const requestsApi = {
  get: (id: string) => http.get<BloodRequest>(`/api/requests/${encodeURIComponent(id)}`),
  urgent: () => http.get<BloodRequest[]>('/api/requests/urgent'),
  bySite: (siteId: number) => http.get<BloodRequest[]>(`/api/requests/site/${siteId}`),
  create: (body: BloodRequestInput) => http.post<BloodRequest>('/api/requests', body),
  setStatus: (id: string, status: RequestStatus) =>
    http.patch<BloodRequest>(`/api/requests/${encodeURIComponent(id)}/status`, { status }),
  verify: (id: string) => http.post<BloodRequest>(`/api/requests/${encodeURIComponent(id)}/verify`),
};

export const useBloodRequest = (id: string | undefined) =>
  useQuery({ queryKey: qk.request(id ?? ''), queryFn: () => requestsApi.get(id!), enabled: !!id });

export const useUrgentRequests = () => useQuery({ queryKey: qk.urgentRequests, queryFn: requestsApi.urgent });

export const useSiteRequests = (siteId: number | undefined) =>
  useQuery({
    queryKey: qk.siteRequests(siteId ?? 0),
    queryFn: () => requestsApi.bySite(siteId!),
    enabled: siteId != null,
  });

export function useCreateRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: requestsApi.create,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['requests'] }),
  });
}

export function useSetRequestStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: RequestStatus }) => requestsApi.setStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['requests'] }),
  });
}

export function useVerifyRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: requestsApi.verify,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['requests'] }),
  });
}
