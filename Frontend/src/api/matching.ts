import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, isApiError, isNotFound } from './http';
import { qk } from './keys';
import type { Alert, MatchResult } from './types';

export const matchingApi = {
  run: (requestId: string, limit = 10) =>
    http.post<MatchResult>(`/api/matching/${encodeURIComponent(requestId)}`, undefined, { limit }),
  result: (requestId: string) => http.get<MatchResult>(`/api/matching/${encodeURIComponent(requestId)}/donors`),
  alerts: (donorId: number) => http.get<Alert[]>(`/api/matching/donor/${donorId}/alerts`),
  markRead: (donorId: number, alertId: string) =>
    http.patch<Alert>(`/api/matching/donor/${donorId}/alerts/${encodeURIComponent(alertId)}/read`),
};

export const useAlerts = (donorId: number | undefined) =>
  useQuery({
    queryKey: qk.alerts(donorId ?? 0),
    queryFn: () => matchingApi.alerts(donorId!),
    enabled: donorId != null,
    refetchInterval: 60_000,
  });

/**
 * Stored ranking of a need. A need that was never matched answers 404: that is a normal state, so it
 * resolves to `null` (no error, no toast, no retry) and stays cached until "Find donors" fills it.
 */
export const useMatchResult = (requestId: string | undefined) =>
  useQuery<MatchResult | null>({
    queryKey: qk.match(requestId ?? ''),
    queryFn: async () => {
      try {
        return await matchingApi.result(requestId!);
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    enabled: !!requestId,
    retry: (count, e) => !isNotFound(e) && !(isApiError(e) && e.status < 500) && count < 1,
    staleTime: 60_000,
  });

export function useRunMatching() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, limit }: { requestId: string; limit?: number }) => matchingApi.run(requestId, limit),
    onSuccess: (result) => qc.setQueryData(qk.match(result.requestId), result),
  });
}

/** Marks an alert read and updates the cached list in place (no refetch flash). */
export function useMarkAlertRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ donorId, alertId }: { donorId: number; alertId: string }) => matchingApi.markRead(donorId, alertId),
    meta: { silent: true },
    onSuccess: (_alert, { donorId, alertId }) =>
      qc.setQueryData<Alert[]>(qk.alerts(donorId), (list) =>
        list?.map((a) => (a.id === alertId ? { ...a, read: true } : a)),
      ),
  });
}
