import {
  Activity,
  BadgeCheck,
  Bell,
  CalendarDays,
  ClipboardList,
  HandHeart,
  House,
  LayoutDashboard,
  Package,
  Store,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavItem } from '@/ui';
import type { AppRole } from '@/auth/roles';

/**
 * Sidebar / tab bar entries per role. Paths are absolute.
 */
export const navByRole: Record<AppRole, NavItem[]> = {
  donor: [
    { to: '/donor', label: 'Home', icon: House, end: true },
    { to: '/donor/alerts', label: 'Alerts', icon: Bell },
    { to: '/donor/appointments', label: 'Appointments', icon: CalendarDays },
    { to: '/donor/profile', label: 'Profile', icon: UserRound },
  ],
  hospital: [
    { to: '/hospital', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/hospital/needs', label: 'Needs', icon: ClipboardList },
    { to: '/hospital/appointments', label: 'Appointments', icon: CalendarDays },
    { to: '/hospital/stock', label: 'Stock', icon: Package },
    { to: '/hospital/market', label: 'Surplus market', icon: Store },
  ],
  pharmacy: [
    { to: '/pharmacy', label: 'Stock', icon: Package, end: true },
    { to: '/pharmacy/surplus', label: 'Declare surplus', icon: HandHeart },
    { to: '/pharmacy/market', label: 'Surplus market', icon: Store },
    { to: '/pharmacy/needs', label: 'Needs', icon: ClipboardList },
  ],
  admin: [
    { to: '/admin', label: 'Users', icon: Users, end: true },
    { to: '/admin/pending', label: 'Pending sites', icon: BadgeCheck },
    { to: '/admin/platform', label: 'Platform', icon: Activity },
  ],
};
