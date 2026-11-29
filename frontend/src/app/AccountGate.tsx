import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { primaryRole, Splash, useAuth, useMe } from '@/auth';
import { appRoleFromApi, clearSignupRole, signupIntent } from '@/auth/signup';
import { SiteOnboarding } from '@/pages/site/SiteOnboarding';
import { VerificationScreen } from '@/pages/site/Verification';

/**
 * Sits above every role area and decides what a signed-in person may see:
 * - a hospital / pharmacy waiting for verification, or turned down, sees only that screen;
 * - a site approved since its token was issued sees "verified" until a fresh token brings the role;
 * - a first login that started as a hospital / pharmacy sign-up (stored role, else the token's `azp`)
 *   gets the site onboarding; donors keep theirs inside the donor area.
 * Otherwise the role areas render as before.
 */
export function AccountGate() {
  const auth = useAuth();
  const { me, isLoading, needsOnboarding } = useMe();
  const intent = signupIntent(auth.clientId);
  const isSiteOrAdmin = auth.hasRole('admin', 'hospital', 'pharmacy');
  const siteSignup = intent !== 'donor' && !isSiteOrAdmin;

  // Once a profile exists, the sign-up choice has done its job.
  useEffect(() => {
    if (me) clearSignupRole();
  }, [me]);

  if (me?.status === 'PENDING_VERIFICATION') return <VerificationScreen me={me} mode="pending" />;
  if (me?.status === 'REJECTED') return <VerificationScreen me={me} mode="rejected" />;
  if (me?.status === 'ACTIVE' && (me.role === 'HOSPITAL' || me.role === 'PHARMACY') && !auth.hasRole(appRoleFromApi[me.role])) {
    return <VerificationScreen me={me} mode="approved" />;
  }
  if (needsOnboarding && siteSignup) return <SiteOnboarding role={intent === 'pharmacy' ? 'pharmacy' : 'hospital'} />;
  // Without a usable role yet (or mid site sign-up), wait for the profile instead of flashing another area.
  if (isLoading && (siteSignup || !primaryRole(auth.roles))) return <Splash />;
  return <Outlet />;
}
