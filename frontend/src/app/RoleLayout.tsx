import { Navigate, Outlet } from 'react-router-dom';
import { useAlerts } from '@/api/matching';
import { usePendingSites } from '@/api/users';
import { useRoleTheme } from '@/brand/roles';
import { roleHome, roleLabel, useAuth, useMe, type AppRole } from '@/auth';
import { AppShell, ErrorState, Skeleton, type NavItem } from '@/ui';
import { errorText } from '@/api/queryClient';
import { DonorOnboarding } from '@/pages/donor/Onboarding';
import { NoProfile } from '@/pages/shared/NoProfile';
import { navByRole } from './nav';

function ShellSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="space-y-4">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-40 w-full" rounded="rounded-card" />
      <Skeleton className="h-64 w-full" rounded="rounded-card" />
    </div>
  );
}

/** Shell + guard for one role area. Loads the MediLink profile; a donor without one goes to onboarding. */
export function RoleLayout({ role }: { role: AppRole }) {
  const auth = useAuth();
  const { me, isLoading, isError, error, needsOnboarding, refetch } = useMe();
  const alerts = useAlerts(role === 'donor' ? me?.id : undefined);
  const allowed = auth.hasRole(role);
  const pending = usePendingSites(role === 'admin' && allowed);
  // The shell, primary buttons, selected nav and focus ring follow the area's role.
  useRoleTheme(allowed ? role : undefined);

  if (!allowed) {
    const home = auth.roles[0];
    return <Navigate to={home ? roleHome[home] : '/'} replace />;
  }
  if (needsOnboarding && role === 'donor') return <DonorOnboarding />;

  const unread = alerts.data?.filter((a) => !a.read).length ?? 0;
  const nav: NavItem[] = navByRole[role].map((n) =>
    n.to === '/donor/alerts' ? { ...n, badge: unread } : n.to === '/admin/pending' ? { ...n, badge: pending.data?.length ?? 0 } : n,
  );
  const p = auth.profile;
  const name = me ? (me.siteName ?? `${me.firstName} ${me.lastName}`) : p.name || [p.givenName, p.familyName].filter(Boolean).join(' ') || p.username;

  return (
    <AppShell nav={nav} user={{ name, detail: me?.email ?? p.email, roleLabel: roleLabel[role] }} onLogout={auth.logout}>
      {isLoading ? (
        <ShellSkeleton />
      ) : isError ? (
        <ErrorState message={errorText(error)} onRetry={() => refetch()} />
      ) : needsOnboarding ? (
        <NoProfile role={role} />
      ) : (
        <Outlet />
      )}
    </AppShell>
  );
}
