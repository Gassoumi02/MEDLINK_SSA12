import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RotateCw, ShieldAlert } from 'lucide-react';
import { configureHttp } from '@/api/http';
import { BrandMark, Button } from '@/ui';
import { AuthContext, type AuthState, type TokenProfile } from './AuthContext';
import { authStateFromKeycloak, getKeycloak, initKeycloak, login, registerAs } from './keycloak';
import type { AppRole } from './roles';
import { Welcome } from './Welcome';

export function Splash({ children }: { children?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      <BrandMark size="lg" />
      {children ?? (
        <div className="h-1 w-28 overflow-hidden rounded-full bg-fill" role="status" aria-label="Signing in">
          <div className="skeleton h-full w-full" />
        </div>
      )}
    </div>
  );
}

/**
 * Real provider: Keycloak check-sso with PKCE S256, then wires the bearer into the API client.
 * Visitors who are not signed in get the Welcome screen (Create account / Sign in).
 */
export function KeycloakAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    initKeycloak()
      .then((authenticated) => {
        if (cancelled) return;
        if (!authenticated) {
          setAnonymous(true);
          return;
        }
        const auth = authStateFromKeycloak();
        const keycloak = getKeycloak();
        configureHttp({ getToken: auth.getToken, onUnauthorized: () => keycloak.updateToken(-1).catch(() => login()) });
        keycloak.onAuthRefreshSuccess = () => setState(authStateFromKeycloak());
        setState(auth);
      })
      .catch(() => !cancelled && setError('MediLink can’t reach the sign-in service. Check that Keycloak is running, then try again.'));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (error) {
    return (
      <Splash>
        <div className="flex max-w-sm flex-col items-center gap-4">
          <ShieldAlert size={28} style={{ color: 'var(--orange)' }} aria-hidden />
          <p className="text-callout text-label-2">{error}</p>
          <Button variant="tinted" icon={<RotateCw size={16} />} onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </Button>
        </div>
      </Splash>
    );
  }
  if (anonymous) return <Welcome onRegister={(role) => void registerAs(role)} onLogin={() => void login()} />;
  if (!state) return <Splash />;
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

/** Fixed identity, for tests, the component gallery and Storybook-like previews. */
export function StaticAuthProvider({
  roles = ['donor'],
  profile,
  token = 'test-token',
  onLogout,
  clientId,
  onRefresh,
  children,
}: {
  roles?: AppRole[];
  profile?: Partial<TokenProfile>;
  token?: string;
  onLogout?: () => void;
  /** The token's `azp` (which Keycloak client signed the person in). */
  clientId?: string;
  onRefresh?: () => Promise<boolean>;
  children: ReactNode;
}) {
  const value = useMemo<AuthState>(() => {
    const getToken = async () => token;
    configureHttp({ getToken });
    return {
      profile: { sub: 'donor', username: 'donor', givenName: 'Amira', familyName: 'Trabelsi', email: 'amira.trabelsi@example.com', ...profile },
      roles,
      hasRole: (...r) => r.some((x) => roles.includes(x)),
      clientId,
      refresh: onRefresh ?? (async () => true),
      getToken,
      logout: onLogout ?? (() => {}),
    };
  }, [roles, profile, token, onLogout, clientId, onRefresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
