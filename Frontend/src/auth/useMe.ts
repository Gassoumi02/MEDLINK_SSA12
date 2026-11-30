import { useMeQuery } from '@/api/users';

/**
 * The signed-in person's MediLink profile (`GET /api/users/me`).
 * - `me`: the profile, `undefined` while loading.
 * - `needsOnboarding`: true when the service answered 404 (first login).
 */
export function useMe() {
  const q = useMeQuery();
  return {
    me: q.data ?? undefined,
    isLoading: q.isLoading,
    isError: q.isError,
    error: q.error,
    needsOnboarding: q.isSuccess && q.data === null,
    refetch: q.refetch,
  };
}
