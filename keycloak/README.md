# Keycloak realm `medilink`

`medilink-realm.json` is the official realm. Keycloak 26 imports it at start-up
(`start-dev --import-realm`, file mounted in `/opt/keycloak/data/import/`). It is imported only when the realm doesn't exist yet,
so after editing it, recreate the container (`docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --no-deps --force-recreate keycloak`; there is no Keycloak volume).
Recreating re-imports the realm: users registered at runtime are lost, while the seeded test users below stay.

- Admin console: http://localhost:8180 (admin / admin, from `KC_BOOTSTRAP_ADMIN_*` in the compose file).
- Issuer: `http://localhost:8180/realms/medilink`. Compose sets `KC_HOSTNAME=http://localhost:8180`, so tokens carry this issuer even when
  they are requested over the Docker network (`http://keycloak:8080`). Services fetch the keys from `http://keycloak:8080/realms/medilink/protocol/openid-connect/certs`.

## Roles (realm roles)
`donor`, `hospital`, `pharmacy`, `admin`. Services map `realm_access.roles` to `ROLE_DONOR|HOSPITAL|PHARMACY|ADMIN`.

Self-registered users get `default-roles-medilink`, which includes `donor`. Its composites are declared on the role
itself in `roles.realm`, because Keycloak ignores `defaultRole.composites` on import. The built-in `offline_access` and
`uma_authorization` roles are listed there too, because a composite can only reference a role that is declared.
Hospitals and pharmacies that sign up start with `donor` too; user-service removes it when they register as a site and adds
`hospital` or `pharmacy` when an admin approves them (ROLE-SIGNUP-SPEC.md).

No password policy is set. `length(8)` was tried: Keycloak validates the seeded passwords against it on import and refuses
to start (`ERROR: invalidPasswordMinLengthMessage`), because `admin` and `donor` are 5 characters. The register form's own
hint and inline check still ask for 8 characters.

## Login theme `medilink`

`themes/medilink/login/` replaces Keycloak's stock pages for sign in, create account, password reset and the related
pages. The realm selects it with `"loginTheme": "medilink"`. Compose mounts `./keycloak/themes` on `/opt/keycloak/themes`
(read-only), and theme caching is off (`KC_SPI_THEME_CACHE_*=false`, `KC_SPI_THEME_STATIC_MAX_AGE=-1`), so an edit
shows up on the next page reload with no restart.

- `parent=base`, so the theme owns all the markup and CSS. PatternFly is not loaded. `theme.properties` maps the `kc*` class
  properties to `ml-*` classes, so the base pages we don't override still pick up our fields and buttons.
- Overridden templates: `template.ftl` (split layout), `login.ftl`, `register.ftl`, `login-reset-password.ftl`,
  `login-update-password.ftl`, `info.ftl`, `error.ftl`, `login-page-expired.ftl`, `logout-confirm.ftl`.
  Field `name`/`id`s and form actions are the ones the base theme uses (`username`, `password`, `password-confirm`,
  `email`, `firstName`, `lastName`, `#kc-login`, ...). Errors render under their field through `messagesPerField`.
- `messages/messages_en.properties`: MediLink copy. Errors say what to fix. `locales=en`.
- `resources/css/medilink.css`: tokens from `DESIGN-FIRST-IMPRESSION.md` (Venous, Arterial, Oxygen, Plasma, Ink), and the
  app's field (12px radius) and button (14px radius) styles. Light and dark follow `prefers-color-scheme`, and the
  layout holds down to 360px. Inter is self-hosted in `resources/fonts/`, with the system font stack first.
- `resources/js/pulse.js`: vanilla port of the frontend's `src/brand/pulse-engine.ts` (same coastline, donors, seed and
  timeline). It adds a `strip` layout for the 140px band shown on phones. If you change the React engine, port the change here too.
- `resources/js/forms.js`: inline validation on register and update password. It checks a field on blur, re-checks while the
  person corrects it, and checks every field on submit. Keycloak's server-side validation still decides.
- `resetPasswordAllowed` is on, so the "Forgot password?" link shows. No SMTP server is configured, so the email itself is not sent.

### Role themes (donor, hospital, pharmacy)

The client the person came from picks the palette and the copy. `template.ftl` reads `client.clientId`:

| Client | `data-role` | Hero | Fill (white text) | Glow (map hospitals, rings, routes) | Register title |
|---|---|---|---|---|---|
| `medilink-frontend` (and any other) | `donor` | `#2A0714` / `#3E0B1E` | `#D3003F` | `#FF375F` | Create your donor account |
| `medilink-hospital` | `hospital` | `#062A2E` / `#0B3D42` | `#0A7878` | `#30C7C0` | Register your hospital |
| `medilink-pharmacy` | `pharmacy` | `#08261A` / `#0E3A27` | `#0F7A47` | `#34C77B` | Register your pharmacy |

- `template.ftl` sets `<html data-role="…">`, the `theme-color` meta and the canvas `data-pulse-glow`. It exports `mlRole` and
  the function `roleMsg(key)`, which returns `key.hospital` / `key.pharmacy` and falls back to `key` (the donor copy). Other templates
  use them as `layout.mlRole` and `layout.roleMsg(...)`.
- `medilink.css`: only the `--role-*` primitives change per role (`html[data-role='hospital']`, `…'pharmacy'`); every other token
  is built from them, in light and dark. Donor dots on the map stay Oxygen blue for every role.
- Hospital: the spec's accent `#0E8A8A` is only 4.18:1 with white text, so white-text fills (primary button, avatar) use `#0A7878`
  (5.29:1) and `#0E8A8A` stays for non-text accents. Links on light: `#0A7373` (hospital), `#0C6B3E` (pharmacy).
- Role copy is in `messages_en.properties` (`registerTitle.*`, `doRegister.*`, `ml.heroTitle.*`, `ml.heroSub.*`, `ml.registerSub.*`,
  `ml.hintEmail.*`, `ml.footnote.*`). Hospital and pharmacy register pages also show `ml.reviewNote`
  ("Your organisation is reviewed by MediLink before it goes live.").
- `pulse.js` takes `glow: '#RRGGBB'` (or `data-pulse-glow`) for the hospital dots, the ring and the end of each route.

To check the theme, open http://localhost:3000 and click "Sign in". To see a role page directly (PKCE clients need a challenge):

```
http://localhost:8180/realms/medilink/protocol/openid-connect/registrations?client_id=medilink-hospital&redirect_uri=http%3A%2F%2Flocalhost%3A3000%2F&response_type=code&scope=openid&code_challenge=abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ&code_challenge_method=S256
```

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
| `medilink-hospital` | public, PKCE S256, same settings as `medilink-frontend` | hospital sign-up (teal theme) |
| `medilink-pharmacy` | public, PKCE S256, same settings as `medilink-frontend` | pharmacy sign-up (green theme) |
| `donation-service` | confidential, service account (secret `donation-service-secret`, role `admin`) | Donation's stock-retry job (client credentials) |
| `user-service` | confidential, service account only (secret `user-service-secret`, standard flow off) | User service's Keycloak admin calls: approve/reject sites, remove `donor` from pending sites |

The `service-account-user-service` user has the `realm-management` client roles `manage-users`, `view-users`, `query-users` and
`view-realm` (set with `clientRoles` on the user in the import). It can read and change users and read realm roles, but not change
realm settings (`PUT /admin/realms/medilink` gives 403). Compose passes `KEYCLOAK_ADMIN_URL`, `KEYCLOAK_ADMIN_REALM`,
`KEYCLOAK_ADMIN_CLIENT_ID` and `KEYCLOAK_ADMIN_CLIENT_SECRET` to user-service.

Tokens from all three public clients are accepted by the gateway and the services (issuer and signature only, no audience check).

`medilink-frontend` (and the hospital and pharmacy clients): redirect URIs `http://localhost:3000/*` (Docker / nginx) and `http://localhost:5173/*` (Vite dev server),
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
