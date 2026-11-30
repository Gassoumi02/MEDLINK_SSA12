import { Navigate, type RouteObject } from 'react-router-dom';
import { Users } from 'lucide-react';
import { roleHome, primaryRole, useAuth } from '@/auth';
import { DonorHome, DonorAlerts } from '@/pages/donor/Home';
import { AlertDetail } from '@/pages/donor/AlertDetail';
import { DonorAppointments } from '@/pages/donor/Appointments';
import { DonorProfile } from '@/pages/donor/Profile';
import { HospitalDashboard } from '@/pages/hospital/Dashboard';
import { HospitalNeeds } from '@/pages/hospital/Needs';
import { HospitalNeedDetail } from '@/pages/hospital/NeedDetail';
import { HospitalAppointments } from '@/pages/hospital/Appointments';
import { HospitalStock } from '@/pages/hospital/Stock';
import { PharmacyMarket, PharmacyNeeds, PharmacyStock, PharmacySurplus } from '@/pages/pharmacy/Pharmacy';
import { AdminUsers } from '@/pages/admin/Users';
import { AdminPlatform } from '@/pages/admin/Platform';
import { AdminPending } from '@/pages/admin/Pending';
import { NotFound } from '@/pages/shared/NotFound';
import { EmptyState } from '@/ui';
import { RoleLayout } from './RoleLayout';
import { AccountGate } from './AccountGate';

/** "/" sends each person to their role's area. */
function RoleRedirect() {
  const { roles } = useAuth();
  const role = primaryRole(roles);
  if (!role) {
    return (
      <div className="mx-auto max-w-md px-4 pt-24">
        <EmptyState icon={<Users size={24} />} title="No MediLink role on this account" message="Ask an administrator to give you the donor, hospital, pharmacy or admin role." />
      </div>
    );
  }
  return <Navigate to={roleHome[role]} replace />;
}

/** Each role area is `RoleLayout` (guard + shell + profile) with child pages. */
const roleAreas: RouteObject[] = [
  { path: '/', element: <RoleRedirect /> },
  {
    path: '/donor',
    element: <RoleLayout role="donor" />,
    children: [
      { index: true, element: <DonorHome /> },
      { path: 'alerts', element: <DonorAlerts /> },
      { path: 'alerts/:alertId', element: <AlertDetail /> },
      { path: 'appointments', element: <DonorAppointments /> },
      { path: 'profile', element: <DonorProfile /> },
    ],
  },
  {
    path: '/hospital',
    element: <RoleLayout role="hospital" />,
    children: [
      { index: true, element: <HospitalDashboard /> },
      { path: 'needs', element: <HospitalNeeds /> },
      { path: 'needs/:requestId', element: <HospitalNeedDetail /> },
      { path: 'appointments', element: <HospitalAppointments /> },
      { path: 'stock', element: <HospitalStock /> },
      { path: 'market', element: <PharmacyMarket declareTo="/hospital/stock" /> },
    ],
  },
  {
    path: '/pharmacy',
    element: <RoleLayout role="pharmacy" />,
    children: [
      { index: true, element: <PharmacyStock /> },
      { path: 'surplus', element: <PharmacySurplus /> },
      { path: 'market', element: <PharmacyMarket /> },
      { path: 'needs', element: <PharmacyNeeds /> },
    ],
  },
  {
    path: '/admin',
    element: <RoleLayout role="admin" />,
    children: [
      { index: true, element: <AdminUsers /> },
      { path: 'pending', element: <AdminPending /> },
      { path: 'platform', element: <AdminPlatform /> },
    ],
  },
];

/**
 * Route table. `AccountGate` first (pending / rejected sites and site onboarding), then each role area.
 */
export const appRoutes: RouteObject[] = [{ element: <AccountGate />, children: roleAreas }, { path: '*', element: <NotFound /> }];

/** Opt in to the React Router v7 behaviours now (also silences the upgrade warnings). */
export const routerFuture = {
  v7_relativeSplatPath: true,
  v7_fetcherPersist: true,
  v7_normalizeFormMethod: true,
  v7_partialHydration: true,
  v7_skipActionErrorRevalidation: true,
} as const;
