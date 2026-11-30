# MediLink — User Service

Users, roles, donor blood group and location. Port **8081**, PostgreSQL, Eureka name **`user-service`**.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | nothing (H2 in memory, no Eureka, **no security**) |
| default | `.\mvnw.cmd spring-boot:run` | PostgreSQL `localhost:5432/medilink_users` (medilink/medilink), Eureka `:8761`, Keycloak `:8180` |
| `docker` | set by the Dockerfile | compose hosts `postgres-user`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify` (H2, no Docker needed).

### Full stack (real PostgreSQL + Keycloak + Eureka)
`dev-stack/` stands in for the team's root compose file. It has a minimal Eureka server, a dev realm (`keycloak/medilink-realm-dev.json`) and an end-to-end test script:
```bash
cd user-service/dev-stack
docker compose up -d --build     # postgres :5432, keycloak :8180, eureka :8761, user-service :8081
./smoke-test.sh                  # 18 checks: 401/403 rules, /me, self-registration, Eureka
docker compose down              # add -v to wipe the database
```
Test logins (password = username): `admin`, `hospital`, `pharmacy`, `donor`, `newdonor` (has no profile yet). Keycloak admin console: http://localhost:8180 (admin/admin).
The dev realm gives these users fixed ids equal to their usernames, so they match the demo data's `keycloakId`. The team realm can do the same.

- Swagger UI: http://localhost:8081/swagger-ui.html
- Health: http://localhost:8081/actuator/health
- H2 console (dev only): http://localhost:8081/h2-console, JDBC URL `jdbc:h2:mem:medilink_users`, user `sa`

Environment overrides: `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `EUREKA_URL`, `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_JWK_SET_URI`, `SECURITY_ENABLED`, `DEMO_DATA_ENABLED`.

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/users` | authenticated | 201 + `Location`. 400 if role rules broken, 409 if email used |
| GET | `/api/users/{id}` | authenticated | 404 if unknown |
| GET | `/api/users?role=DONOR` | admin | active users |
| GET | `/api/users/me` | authenticated | profile whose `keycloakId` = token `sub` |
| GET | `/api/users/donors?bloodGroups=O-,O+` | authenticated | **for Matching** |
| GET | `/api/users/sites/{id}/exists` | authenticated | **for Request** |
| PUT | `/api/users/{id}` | owner or admin | full update |
| PATCH | `/api/users/{id}/location` | owner or admin | `{latitude, longitude}` |
| DELETE | `/api/users/{id}` | admin | soft delete (`active=false`), 204 |

Errors use RFC 7807 `ProblemDetail` (`title`, `detail`, and `errors` per field for validation).

### Rules
- `DONOR`: `bloodGroup`, `latitude` and `longitude` are required.
- `HOSPITAL` / `PHARMACY`: `siteName`, `latitude` and `longitude` are required, and there is no blood group.
- Blood groups are written `A+ A- B+ B- AB+ AB- O+ O-` in JSON. `O_NEG` is also accepted. In a URL, encode `+` as `%2B`. A bare `O+` (which arrives as `O `) is understood too.
- Emails are stored lowercased and are unique.
- Security: Keycloak `realm_access.roles` (`donor`, `hospital`, `pharmacy`, `admin`) become `ROLE_*`. A non-admin who creates a profile has it linked to their token `sub`. A non-admin can't create an admin or change their own role.

## Contract for the other services (OpenFeign)

**Matching**: `GET /api/users/donors?bloodGroups=O-` returns:
```json
[{"id":5,"firstName":"Amira","lastName":"Trabelsi","bloodGroup":"O-","latitude":36.8065,"longitude":10.1815,"city":"Tunis"}]
```
Only active donors that have a position. Without `bloodGroups`, every active donor is returned.

**Request**: `GET /api/users/sites/{id}/exists` always returns 200:
```json
{"id":2,"exists":true,"role":"HOSPITAL","siteName":"Hôpital Charles Nicolle","latitude":36.8024,"longitude":10.1625}
```
`exists=false` (other fields null) if the id is unknown, inactive or not a hospital or pharmacy.

```java
@FeignClient(name = "user-service")
public interface UserClient {
    @GetMapping("/api/users/sites/{id}/exists")
    SiteCheck siteExists(@PathVariable Long id);

    @GetMapping("/api/users/donors")
    List<Donor> donors(@RequestParam("bloodGroups") List<String> bloodGroups);
}
```

## Demo data
Loaded at start-up when the table is empty (`DEMO_DATA_ENABLED=false` to skip):
- 1 admin, 2 hospitals (Charles Nicolle in Tunis, Abderrahmen Mami in Ariana) and 1 pharmacy.
- 11 donors covering all 8 groups, 4 of them O−: 3 around Tunis and 1 in Sousse, which checks distance ranking.

`keycloakId` is set to `admin`, `hospital`, `pharmacy` and `donor` for the four test accounts. Replace these with the real Keycloak user ids (`sub`) from `keycloak/medilink-realm.json`, or create the users in the realm with fixed ids.

## Integration snippets

**docker-compose.yml** (Omar):
```yaml
  postgres-user:
    image: postgres:16
    environment:
      POSTGRES_DB: medilink_users
      POSTGRES_USER: medilink
      POSTGRES_PASSWORD: medilink
    ports: ["5432:5432"]
    volumes: [postgres-user-data:/var/lib/postgresql/data]

  user-service:
    build: ./user-service
    ports: ["8081:8081"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
    depends_on: [postgres-user, eureka-server, keycloak]
```

**api-gateway application.yml** (Omar):
```yaml
        - id: user-service
          uri: lb://user-service
          predicates:
            - Path=/api/users/**
        - id: user-service-docs
          uri: lb://user-service
          predicates:
            - Path=/user-service/v3/api-docs
          filters:
            - RewritePath=/user-service/v3/api-docs, /v3/api-docs
```

**CI** (Aziz): run `mvn -B verify` in `user-service/`. Java 17 is enough, no services needed.

## Self-registration by role and site verification
| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/users/registrations` | any signed-in account, once | DONOR → `ACTIVE`. HOSPITAL / PHARMACY → `PENDING_VERIFICATION` (needs `licenseNumber`); their default Keycloak role `donor` is removed. ADMIN → 403. Second profile → 409 |
| GET | `/api/users/pending` | admin | sites waiting for verification, oldest first |
| POST | `/api/users/{id}/approve` | admin | Keycloak first (add `hospital`/`pharmacy`, remove `donor`), then `ACTIVE`. Keycloak down → 503, still pending |
| POST | `/api/users/{id}/reject` | admin | body `{"reason":"..."}` (3–300 chars) → `REJECTED` |

- `status` is now in every user JSON (`/me` too): `ACTIVE | PENDING_VERIFICATION | REJECTED`, with `licenseNumber`,
  `rejectionReason`, `verifiedAt`, `verifiedBy`, `keycloakSyncPending`. Existing rows become `ACTIVE`.
- Only `ACTIVE` accounts count in `/donors` (Matching) and `/sites/{id}/exists` (Request): a pending hospital is "not found".
- If Keycloak is down while a site registers, the profile is still saved (pending) with `keycloakSyncPending=true`;
  approving it re-applies the role changes.

### Keycloak Admin API
Confidential client `user-service` with a service account holding the `realm-management` roles
`manage-users`, `view-users`, `query-users`, `view-realm`.

| Property | Env | Default |
| --- | --- | --- |
| `medilink.keycloak.admin.enabled` | `KEYCLOAK_ADMIN_ENABLED` | `true` (`false` in dev/test: changes only logged) |
| `medilink.keycloak.admin.base-url` | `KEYCLOAK_ADMIN_URL` | `http://localhost:8180` (docker: `http://keycloak:8080`) |
| `medilink.keycloak.admin.realm` | `KEYCLOAK_ADMIN_REALM` | `medilink` |
| `medilink.keycloak.admin.token-uri` | `KEYCLOAK_ADMIN_TOKEN_URI` | `{base-url}/realms/{realm}/protocol/openid-connect/token` |
| `medilink.keycloak.admin.client-id` / `client-secret` | `KEYCLOAK_ADMIN_CLIENT_ID` / `KEYCLOAK_ADMIN_CLIENT_SECRET` | `user-service` / `user-service-secret` |
