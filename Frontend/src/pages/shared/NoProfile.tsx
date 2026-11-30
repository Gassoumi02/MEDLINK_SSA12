import { UserRoundX } from 'lucide-react';
import { EmptyState } from '@/ui';
import { roleLabel, type AppRole } from '@/auth/roles';

/** A hospital / pharmacy / admin account with no MediLink profile: an admin has to create it. */
export function NoProfile({ role }: { role: AppRole }) {
  return (
    <EmptyState
      className="mt-10"
      icon={<UserRoundX size={24} />}
      title="Your profile isn’t set up yet"
      message={`This ${roleLabel[role].toLowerCase()} account has no MediLink profile. Ask an administrator to create it.`}
    />
  );
}
