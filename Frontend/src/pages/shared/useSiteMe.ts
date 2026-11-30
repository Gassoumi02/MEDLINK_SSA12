import { useMe } from '@/auth';
import type { User } from '@/api/types';

/** Inside the hospital, pharmacy and admin areas the profile is loaded by RoleLayout. For a site, `id` is the site id. */
export function useSiteMe(): User {
  const { me } = useMe();
  if (!me) throw new Error('useSiteMe must be used inside a role area');
  return me;
}

export const siteLabel = (u: Pick<User, 'siteName' | 'firstName' | 'lastName'>) => u.siteName ?? `${u.firstName} ${u.lastName}`;
