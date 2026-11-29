# MediLink — web app

The React app for MediLink. Hospitals publish urgent blood needs, the platform alerts the nearest compatible donors, donors book a slot, and the donation updates the stock.

Stack: Vite, React 18, TypeScript (strict), React Router 6, TanStack Query 5, keycloak-js (PKCE S256), Tailwind CSS 3 on CSS-variable tokens, framer-motion, lucide-react, react-leaflet with OpenStreetMap tiles, and date-fns. Tests use Vitest, Testing Library and MSW.

The app talks only to the API gateway (`/api/**` on `API_URL`, default `http://localhost:8080`) and signs in with Keycloak realm `medilink`, client `medilink-frontend`.

## Run locally

```bash
npm ci
npm run dev                      # http://localhost:5173
PORT=3000 npm run dev            # http://localhost:3000, if the Keycloak client only allows :3000
```

Test logins (the password is the username): `donor`, `newdonor` (no profile yet, so it opens onboarding), `hospital`, `pharmacy` and `admin`.

The component gallery is at `/__gallery` in dev only. It shows every shared component in light and dark mode and needs no sign-in.

### Without the gateway

If port 8080 is not running, the dev server can proxy straight to the services on ports 8081 to 8086:

```bash
MEDILINK_DEV_PROXY=services VITE_API_URL=http://localhost:3000 PORT=3000 npm run dev
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the dev server (`PORT`, default 5173) |
| `npm run lint` | Runs ESLint with zero warnings allowed |
| `npm run typecheck` | Runs `tsc --noEmit` |
| `npm test -- --run` | Runs Vitest once: components and donor flows against MSW mocks |
| `npm run build` | Type-checks, then builds `dist/` |

## Configuration

One build runs anywhere. `index.html` loads `/env.js` before the app, and its values win over the build-time variables:

| Runtime (`env.js`, container env) | Build time (`.env`) | Default |
| --- | --- | --- |
| `API_URL` | `VITE_API_URL` | `http://localhost:8080` |
| `KEYCLOAK_URL` | `VITE_KEYCLOAK_URL` | `http://localhost:8180` |
| `KEYCLOAK_REALM` | `VITE_KEYCLOAK_REALM` | `medilink` |
| `KEYCLOAK_CLIENT_ID` | `VITE_KEYCLOAK_CLIENT_ID` | `medilink-frontend` (donor sign-up and every sign in) |
| `KEYCLOAK_HOSPITAL_CLIENT_ID` | `VITE_KEYCLOAK_HOSPITAL_CLIENT_ID` | `medilink-hospital` (hospital sign-up) |
| `KEYCLOAK_PHARMACY_CLIENT_ID` | `VITE_KEYCLOAK_PHARMACY_CLIENT_ID` | `medilink-pharmacy` (pharmacy sign-up) |
| `MAP_TILES_LIGHT` | `VITE_MAP_TILES_LIGHT` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` |
| `MAP_TILES_DARK` | `VITE_MAP_TILES_DARK` | `https://tile.openstreetmap.org/{z}/{x}/{y}.png` (darkened with a CSS filter) |

`public/env.js` is empty in the repository. In the container, `docker/40-medilink-env.sh` rewrites it at start-up.

The Keycloak client must allow the app's origin as a redirect URI (`http://localhost:3000/*`, and `http://localhost:5173/*` for the Vite default) and as a web origin. The gateway's CORS must allow the same origins.

## Docker

```bash
docker build -t medilink-frontend .
docker run -p 3000:3000 \
  -e API_URL=http://localhost:8080 \
  -e KEYCLOAK_URL=http://localhost:8180 \
  -e KEYCLOAK_REALM=medilink \
  -e KEYCLOAK_CLIENT_ID=medilink-frontend \
  medilink-frontend
```

- The image builds on `node:20-alpine` and serves from `nginx:alpine` on port **3000**, with an SPA fallback and long caching for hashed assets. `env.js` and `index.html` are never cached.
- `GET /healthz` returns `ok`, and the image's `HEALTHCHECK` calls it with `wget`.
- The URLs are the browser's view of the network, so use `localhost` addresses, not compose service names.

Compose snippet:

```yaml
  frontend:
    build: ./frontend
    ports: ["3000:3000"]
    environment:
      API_URL: http://localhost:8080
      KEYCLOAK_URL: http://localhost:8180
      KEYCLOAK_REALM: medilink
      KEYCLOAK_CLIENT_ID: medilink-frontend
    depends_on: [api-gateway, keycloak]
```

## Layout

```
src/
  app/        routes.tsx (route table), RoleLayout (guard + shell + profile), nav.ts (menu per role), Providers
  auth/       Keycloak init (login-required, PKCE S256), roles, token refresh, logout, useAuth(), useMe()
  api/        typed client + TanStack Query hooks per service, ApiError, query keys
  ui/         design system (tokens in styles/index.css), see CONTRIBUTING-UI.md
  pages/      donor/ (built), shared/ (coming soon, not found), Gallery.tsx (dev)
  lib/        date and distance formatting
  test/       MSW server, fixtures, render helpers
```

Read [CONTRIBUTING-UI.md](./CONTRIBUTING-UI.md) before you build a page.
