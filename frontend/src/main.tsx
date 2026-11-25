import { StrictMode, lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router-dom';
// Inter, self-hosted (unicode-range subsets, font-display: swap), so no third-party stylesheet blocks rendering. The system font stays first in the stack.
import '@fontsource-variable/inter';
import './styles/index.css';
import { Providers } from './app/Providers';
import { appRoutes, routerFuture } from './app/routes';
import { KeycloakAuthProvider } from './auth/AuthProvider';

const root = createRoot(document.getElementById('root')!);

// Dev-only component gallery, reachable without signing in.
const Gallery = import.meta.env.DEV ? lazy(() => import('./pages/Gallery')) : null;

if (Gallery && window.location.pathname.startsWith('/__gallery')) {
  root.render(
    <StrictMode>
      <Providers>
        <Suspense fallback={null}>
          <Gallery />
        </Suspense>
      </Providers>
    </StrictMode>,
  );
} else {
  const router = createBrowserRouter(appRoutes, { future: routerFuture });
  root.render(
    <StrictMode>
      <Providers>
        <KeycloakAuthProvider>
          <RouterProvider router={router} future={{ v7_startTransition: true }} />
        </KeycloakAuthProvider>
      </Providers>
    </StrictMode>,
  );
}
