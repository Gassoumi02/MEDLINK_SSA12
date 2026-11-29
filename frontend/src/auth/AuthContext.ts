import { createContext, useContext } from 'react';
import type { AppRole } from './roles';

export interface TokenProfile {
  sub: string;
  username: string;
  email?: string;
  givenName?: string;
  familyName?: string;
  name?: string;
  phone?: string;
}

export interface AuthState {
  profile: TokenProfile;
  roles: AppRole[];
  hasRole: (...roles: AppRole[]) => boolean;
  /** The Keycloak client that issued the token (`azp`): tells which sign-up the person started. */
  clientId?: string;
  /** Forces a token refresh, so roles granted since sign in (e.g. after approval) arrive. */
  refresh?: () => Promise<boolean>;
  /** A fresh access token (refreshed when it expires within 30 s). */
  getToken: () => Promise<string | undefined>;
  logout: () => void;
}

export const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside an AuthProvider');
  return ctx;
}
