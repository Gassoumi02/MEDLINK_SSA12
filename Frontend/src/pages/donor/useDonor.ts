import { useMe } from '@/auth';
import type { User } from '@/api/types';

/** Inside the donor area the profile is loaded by RoleLayout, so it is always there. */
export function useDonor(): User {
  const { me } = useMe();
  if (!me) throw new Error('useDonor must be used inside the donor area');
  return me;
}
