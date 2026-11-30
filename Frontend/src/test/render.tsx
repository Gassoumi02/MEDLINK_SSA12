import { render } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { createQueryClient } from '@/api/queryClient';
import { Providers } from '@/app/Providers';
import { appRoutes, routerFuture } from '@/app/routes';
import { StaticAuthProvider, type AppRole, type TokenProfile } from '@/auth';

function testClient() {
  const qc = createQueryClient();
  qc.setDefaultOptions({ queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } });
  return qc;
}

/** Renders the real route table at `path`, signed in with the given roles. */
export function renderApp(
  path: string,
  opts: { roles?: AppRole[]; profile?: Partial<TokenProfile>; clientId?: string; onRefresh?: () => Promise<boolean> } = {},
) {
  const router = createMemoryRouter(appRoutes, { initialEntries: [path], future: routerFuture });
  const utils = render(
    <Providers client={testClient()}>
      <StaticAuthProvider roles={opts.roles ?? ['donor']} profile={opts.profile} clientId={opts.clientId} onRefresh={opts.onRefresh}>
        <RouterProvider router={router} future={{ v7_startTransition: true }} />
      </StaticAuthProvider>
    </Providers>,
  );
  return { ...utils, router };
}

/** Renders a single element inside the providers (no router routes). */
export function renderUi(ui: ReactElement) {
  return render(<Providers client={testClient()}>{ui}</Providers>);
}
