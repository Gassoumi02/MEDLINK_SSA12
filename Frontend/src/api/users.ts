import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { http, isNotFound } from './http';
import { qk } from './keys';
import type { LatLng, RegistrationInput, Role, SiteCheck, User, UserInput } from './types';

export const usersApi = {
  me: () => http.get<User>('/api/users/me'),
  get: (id: number) => http.get<User>(`/api/users/${id}`),
  list: (role?: Role) => http.get<User[]>('/api/users', { role }),
  create: (body: UserInput) => http.post<User>('/api/users', body),
  update: (id: number, body: UserInput) => http.put<User>(`/api/users/${id}`, body),
  updateLocation: (id: number, body: LatLng) => http.patch<User>(`/api/users/${id}/location`, body),
  deactivate: (id: number) => http.delete(`/api/users/${id}`),
  site: (id: number) => http.get<SiteCheck>(`/api/users/sites/${id}/exists`),
  register: (body: RegistrationInput) => http.post<User>('/api/users/registrations', body),
  pending: () => http.get<User[]>('/api/users/pending'),
  approve: (id: number) => http.post<User>(`/api/users/${id}/approve`),
  reject: (id: number, reason: string) => http.post<User>(`/api/users/${id}/reject`, { reason }),
};

/** Sign-up (any role): the answer becomes the profile, so the app moves on (donor home, or the pending screen). */
export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: usersApi.register,
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}

/** Admin: hospitals and pharmacies waiting for verification (also drives the nav badge). */
export const usePendingSites = (enabled = true) =>
  useQuery({ queryKey: qk.pending, queryFn: usersApi.pending, enabled, refetchInterval: 60_000 });

/**
 * Approve or reject a pending site. Optimistic: the card leaves the queue at once and comes back if the
 * call fails (the error toast says why).
 */
export function useVerifySite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision, reason }: { id: number; decision: 'approve' | 'reject'; reason?: string }) =>
      decision === 'approve' ? usersApi.approve(id) : usersApi.reject(id, reason ?? ''),
    onMutate: async ({ id }) => {
      await qc.cancelQueries({ queryKey: qk.pending });
      const previous = qc.getQueryData<User[]>(qk.pending);
      qc.setQueryData<User[]>(qk.pending, (list) => list?.filter((u) => u.id !== id));
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(qk.pending, ctx.previous);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.pending });
      void qc.invalidateQueries({ queryKey: ['users', 'list'] });
    },
  });
}

/**
 * The signed-in person's MediLink profile. A 404 means "no profile yet"
 * (first login): `data` is then `null` instead of an error.
 */
export function useMeQuery(enabled = true) {
  return useQuery({
    queryKey: qk.me,
    enabled,
    queryFn: async () => {
      try {
        return await usersApi.me();
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
}

export const useUser = (id: number | undefined) =>
  useQuery({ queryKey: qk.user(id ?? 0), queryFn: () => usersApi.get(id!), enabled: id != null });

export const useUsers = (role?: Role) => useQuery({ queryKey: qk.users(role), queryFn: () => usersApi.list(role) });

/** Several users by id (e.g. the donors of a match result or of a day's appointments), as an id → user map. */
export function useUsersByIds(ids: number[]) {
  const unique = [...new Set(ids)];
  return useQueries({
    queries: unique.map((id) => ({ queryKey: qk.user(id), queryFn: () => usersApi.get(id), staleTime: 5 * 60_000, meta: { silent: true } })),
    combine: (results) => {
      const map = new Map<number, User>();
      results.forEach((r) => r.data && map.set(r.data.id, r.data));
      return { byId: map, isLoading: results.some((r) => r.isLoading) };
    },
  });
}

/** Site name and position for a hospital or pharmacy id. */
export const useSite = (id: number | undefined) =>
  useQuery({
    queryKey: qk.site(id ?? 0),
    queryFn: () => usersApi.site(id!),
    enabled: id != null,
    staleTime: 30 * 60_000,
    meta: { silent: true },
  });

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: usersApi.create,
    onSuccess: (user) => qc.setQueryData(qk.me, user),
  });
}

/** PUT /api/users/{id}: full update (owner or admin). Send every field, the server replaces them all. */
export function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: UserInput & { id: number }) => usersApi.update(id, body),
    onSuccess: (user) => {
      qc.setQueryData(qk.me, user);
    },
  });
}

export function useUpdateLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...pos }: LatLng & { id: number }) => usersApi.updateLocation(id, pos),
    onSuccess: (user) => {
      qc.setQueryData(qk.me, user);
    },
  });
}

export function useDeactivateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: usersApi.deactivate,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users', 'list'] }),
  });
}
