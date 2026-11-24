# Keycloak realm `medilink`

`medilink-realm.json` is the official realm. Keycloak 26 imports it at start-up
(`start-dev --import-realm`, file mounted in `/opt/keycloak/data/import/`). It is imported only when the realm doesn't exist yet,
so after editing it, recreate the container (`docker compose up -d --force-recreate keycloak`; there is no Keycloak volume).

- Admin console: http://localhost:8180 (admin / admin, from `KC_BOOTSTRAP_ADMIN_*` in the compose file).
- Issuer: `http://localhost:8180/realms/medilink`. Compose sets `KC_HOSTNAME=http://localhost:8180`, so tokens carry this issuer even when
  they are requested over the Docker network (`http://keycloak:8080`). Services fetch the keys from `http://keycloak:8080/realms/medilink/protocol/openid-connect/certs`.

## Roles (realm roles)
`donor`, `hospital`, `pharmacy`, `admin`. Services map `realm_access.roles` to `ROLE_DONOR|HOSPITAL|PHARMACY|ADMIN`.

## Test users (password = username)

| Username | Role | Fixed id (`sub`) | User service profile |
|---|---|---|---|
| `admin` | admin | `admin` | 1 (admin) |
| `hospital` | hospital | `hospital` | 2 Hôpital Charles Nicolle |
| `pharmacy` | pharmacy | `pharmacy` | 4 Pharmacie Centrale |
| `donor` | donor | `donor` | 5 Amira Trabelsi (O-) |
| `newdonor` | donor | `newdonor` | none yet (self-registration) |

The fixed ids match the `keycloakId` of the User service demo data, so `GET /api/users/me` works right away.

## Clients

| Client | Type | Used by |
|---|---|---|
| `medilink-frontend` | public, Authorization Code + **PKCE S256**; password grant also on | React app, scripts, tests |
| `donation-service` | confidential, service account (secret `donation-service-secret`, role `admin`) | Donation's stock-retry job (client credentials) |

`medilink-frontend`: redirect URIs `http://localhost:3000/*` (Docker / nginx) and `http://localhost:5173/*` (Vite dev server),
web origins `+` (= the redirect URI origins, for CORS on the token endpoint), post-logout redirect URIs the same two.

## Get a token (scripts)

```bash
curl -s -X POST http://localhost:8180/realms/medilink/protocol/openid-connect/token \
  -d grant_type=password -d client_id=medilink-frontend -d username=hospital -d password=hospital
```

Service account:

```bash
curl -s -X POST http://localhost:8180/realms/medilink/protocol/openid-connect/token \
  -d grant_type=client_credentials -d client_id=donation-service -d client_secret=donation-service-secret
```

These passwords and the client secret are for local development only.
