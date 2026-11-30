# MediLink platform: run everything

This file covers the shared platform pieces: the Eureka server, the Keycloak realm, the full Docker Compose stack,
CI and the demo script. The project overview is in [README.md](README.md).

| Piece | Where |
|---|---|
| Service registry (port 8761) | [`eureka-server/`](eureka-server/README.md) |
| Keycloak realm `medilink` (roles, test users, clients) | [`keycloak/`](keycloak/README.md) |
| Login theme `medilink` (sign in, create account, password reset; donor / hospital / pharmacy palettes by client) | [`keycloak/themes/medilink/login/`](keycloak/README.md#login-theme-medilink) |
| Sign-up clients `medilink-hospital`, `medilink-pharmacy`; admin client `user-service` | [`keycloak/`](keycloak/README.md#clients) |
| Whole stack | `docker-compose.yml` (monorepo layout) + `docker-compose.local.yml` (sibling `medlink-*` folders) |
| CI | `.github/workflows/ci.yml` |
| Scripts | `scripts/up.sh`, `scripts/status.sh`, `scripts/demo.sh` |

## What runs

| Container | Port | Depends on (condition) |
|---|---|---|
| `frontend` (React, nginx) | **3000** | api-gateway, keycloak (started) |
| `api-gateway` | **8080** | eureka-server (healthy), keycloak (started) |
| `eureka-server` | 8761 | |
| `keycloak` (26.0.7, imports `./keycloak`, mounts `./keycloak/themes`, theme cache off) | 8180 | |
| `user-service` + `postgres-user` | 8081 | its database (healthy), eureka-server (healthy), keycloak |
| `request-service` + `mongo-request` | 8082 | same |
| `appointment-service` + `mysql-appointment` | 8083 | same |
| `stock-service` + `neo4j-stock` | 8084 | same |
| `donation-service` + `elasticsearch-donation` | 8085 | same |
| `matching-service` + `redis-matching` | 8086 | same |

Every Java container runs with `SPRING_PROFILES_ACTIVE=docker` and `JAVA_TOOL_OPTIONS=-Xmx256m -XX:+UseSerialGC`.
`user-service` also gets `KEYCLOAK_ADMIN_URL=http://keycloak:8080`, `KEYCLOAK_ADMIN_REALM=medilink`,
`KEYCLOAK_ADMIN_CLIENT_ID=user-service` and `KEYCLOAK_ADMIN_CLIENT_SECRET=user-service-secret` for its Keycloak admin calls
(approving hospital and pharmacy sign-ups).
Elasticsearch and Neo4j heaps are capped at 512m. Plan on about 7 to 8 GB of RAM for Docker (WSL).
Every container has a healthcheck: actuator `/actuator/health` for the Spring apps, `/health/ready` for Keycloak.
The databases are not published on the host.

## Run it

Docker runs inside WSL, so run the scripts there. Use the local override while the services still live in separate
`C:\Users\MSI\medlink-*` folders. That is what `scripts/up.sh` does by default.

```bash
# fresh start: down -v, then up -d --build with the local override, then the status
wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- bash scripts/up.sh

# container state + Eureka registrations
wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- bash scripts/status.sh
```

Without the scripts:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build   # sibling folders
docker compose up -d --build                                                      # monorepo checkout
docker compose -f docker-compose.yml -f docker-compose.local.yml down -v          # stop + wipe the data
```

In a monorepo checkout, which has no sibling folders, run the scripts with `COMPOSE_FILES="-f docker-compose.yml"`.

The services take 1 to 2 minutes to become healthy, and the Gateway needs about 30 s more to see them in Eureka.
The e2e stack (`medlink-e2e`) publishes the same ports, so stop it first.

## URLs

| What | URL |
|---|---|
| **App** | http://localhost:3000 |
| **API Gateway** | http://localhost:8080 (`/api/**`, token required) |
| **Swagger UI, all services** | http://localhost:8080/swagger-ui.html (pick a service at the top right, click **Authorize**, paste a token) |
| Swagger UI per service | http://localhost:8081/swagger-ui.html … http://localhost:8086/swagger-ui.html |
| Platform health (admin) | `GET http://localhost:8080/api/platform/health` |
| **Eureka dashboard** | http://localhost:8761 |
| **Keycloak admin console** | http://localhost:8180 (admin / admin) |

## Test logins (realm `medilink`, password = username)

| Login | Role | Profile |
|---|---|---|
| `admin` | admin | MediLink admin (user 1) |
| `hospital` | hospital | Hôpital Charles Nicolle (site 2) |
| `pharmacy` | pharmacy | Pharmacie Centrale (site 4) |
| `donor` | donor | Amira Trabelsi, O- (donor 5) |
| `newdonor` | donor | no profile yet: the app asks them to register |

Sign-up: donors register through `medilink-frontend` (plum pages), hospitals through `medilink-hospital` (teal), pharmacies
through `medilink-pharmacy` (green). Hospital and pharmacy accounts wait for an admin's approval. After editing
`keycloak/medilink-realm.json`, recreate only Keycloak:
`docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --no-deps --force-recreate keycloak`.

To get a token for curl:

```bash
TOKEN=$(curl -s -X POST http://localhost:8180/realms/medilink/protocol/openid-connect/token \
  -d grant_type=password -d client_id=medilink-frontend -d username=hospital -d password=hospital \
  | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p')
curl -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/requests/urgent
```

## Demo

`scripts/demo.sh` plays the README demo scenario with real calls and checks every answer:
need → matching → booking → donation → stock, then the resilience checks.

```bash
wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- bash scripts/up.sh      # clean data first
wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- bash scripts/demo.sh    # through the gateway (default)
wsl -d Ubuntu-22.04 --cd /mnt/c/Users/MSI/medlink-platform -- env MODE=direct bash scripts/demo.sh   # service ports
```

- `MODE=gateway` (the default) sends every API call to http://localhost:8080. It also checks the gateway: 401 without a token,
  Swagger open, docs routing, and the admin platform health.
  `MODE=direct` calls the ports 8081 to 8086. Readiness always uses each service's own `/actuator/health`.
- The resilience section stops and restarts `stock-service`, `matching-service`, `user-service` and `donation-service` by
  compose service name, from the platform root. It uses the local override when it is present; `COMPOSE_FILES` overrides that.
- `SKIP_RESILIENCE=1` skips the resilience section, so no container is stopped, and exits after the summary.
- The demo data changes as the demo runs, for example donor 5 has just donated. Run `scripts/up.sh` again before a second run.
- The script ends with `N passed, M failed` and exits non-zero on any failure.

## CI

`.github/workflows/ci.yml` runs on every push and pull request:
- **java**: a matrix over `eureka-server`, `api-gateway` and the 6 services. Each runs `mvn -B verify` with Temurin 17 and the Maven cache.
  A folder that isn't in the branch yet is skipped (`hashFiles`).
- **frontend**: Node 20, `npm ci`, `npm run lint`, `npm test -- --run`, `npm run build` in `./frontend`. It is skipped when there is no `frontend/package.json`.

None of the tests need Docker. On its first run, `request-service` downloads MongoDB for Flapdoodle; CI caches it.
