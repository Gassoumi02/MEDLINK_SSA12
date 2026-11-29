# MediLink — API Gateway

Single entry point of the platform. Port **8080**, Eureka name **`api-gateway`**, Spring Cloud Gateway (WebFlux).
It checks the Keycloak token, finds the services in Eureka, routes each call, handles CORS for the frontend and
gathers the 6 Swagger docs in one UI.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | the services on `localhost:8081..8086` (static routes, no Eureka, **no security**) |
| `dev` + real tokens | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev" "-Dspring-boot.run.arguments=--medilink.security.enabled=true"` | same + Keycloak `:8180` |
| default | `.\mvnw.cmd spring-boot:run` | Eureka `:8761`, Keycloak `:8180`, services registered in Eureka |
| `docker` | set by the Dockerfile | compose hosts `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify` (WireMock stands in for the services, no Docker needed).

- Swagger UI, all services: http://localhost:8080/swagger-ui.html (menu at the top right: User, Request, Appointment, Stock, Donation, Matching)
- Health: http://localhost:8080/actuator/health

Environment overrides:

| Variable | Default | Used for |
| --- | --- | --- |
| `EUREKA_URL` | `http://localhost:8761/eureka/` (docker: `http://eureka-server:8761/eureka/`) | registry |
| `KEYCLOAK_ISSUER_URI` | `http://localhost:8180/realms/medilink` | token issuer check |
| `KEYCLOAK_JWK_SET_URI` | docker only: `http://keycloak:8080/realms/medilink/protocol/openid-connect/certs` | token keys over the compose network |
| `CORS_ORIGINS` | `http://localhost:3000,http://localhost:5173` | allowed frontend origins (comma separated) |
| `SECURITY_ENABLED` | `true` (dev: `false`) | `medilink.security.enabled` |
| `USER_SERVICE_URI` … `MATCHING_SERVICE_URI` | `lb://user-service` … | `medilink.services.<name>` target of each route (`lb://` = Eureka, `http://host:port` = static) |

## Routes

| Path | Target | Token |
| --- | --- | --- |
| `/api/users/**` | `lb://user-service` | required |
| `/api/requests/**` | `lb://request-service` | required |
| `GET /api/public/**` | `lb://request-service` (route `request-service-public`) | **open** (anonymised welcome-page data, `/api/public/needs/summary`) |
| `/api/appointments/**` | `lb://appointment-service` | required |
| `/api/stocks/**` | `lb://stock-service` | required |
| `/api/donations/**` | `lb://donation-service` | required |
| `/api/matching/**` | `lb://matching-service` | required |
| `/{service}/v3/api-docs` | `lb://{service}` + `RewritePath` → `/v3/api-docs` | open |
| `GET /api/platform/health` | the gateway itself | **admin** |
| `/swagger-ui.html`, `/swagger-ui/**`, `/webjars/**`, `/v3/api-docs/**`, `/actuator/health/**`, `/actuator/info`, `OPTIONS /**` | gateway | open |

In the `dev` profile every `lb://<name>` becomes `http://localhost:808x` (user 8081, request 8082, appointment 8083,
stock 8084, donation 8085, matching 8086).

- The `Authorization` header is forwarded untouched: each service re-validates the token and applies its own role rules.
- The gateway checks the token like the services: issuer `http://localhost:8180/realms/medilink`, Keycloak
  `realm_access.roles` (`donor`, `hospital`, `pharmacy`, `admin`) become `ROLE_*`.
- `GET /api/public/**` needs no token (other methods → 401). Call it **without** an `Authorization` header: a present
  but invalid token is still rejected with 401. CORS is the same as for `/api`.
- No token or an invalid token on the rest of `/api/**` → **401**. A non-admin on `/api/platform/health` → **403**.

### Platform health (admin page)

`GET /api/platform/health` calls `/actuator/health` of each service (load-balanced WebClient; static URL in `dev`):

```json
[{"service":"user-service","status":"UP","instances":1},
 {"service":"request-service","status":"UP","instances":1},
 {"service":"appointment-service","status":"UP","instances":1},
 {"service":"stock-service","status":"UP","instances":1},
 {"service":"donation-service","status":"DOWN","instances":0},
 {"service":"matching-service","status":"UP","instances":1}]
```

`instances` = instances registered in Eureka; a service that is not registered, does not answer within
`medilink.health.timeout` (3s) or answers `DOWN` is reported `DOWN` with `0` instances.

### Service unavailable

When a service has no registered instance or refuses the connection, the gateway answers **503** `application/problem+json`:

```json
{"type":"about:blank","title":"Service unavailable","status":503,
 "detail":"donation-service is unavailable, please try again later","instance":"/api/donations/donor/5/eligibility"}
```

Other gateway errors are ProblemDetail too (never a stack trace). Errors returned by a service pass through unchanged.

### CORS

Global (`spring.cloud.gateway.globalcors`, also applied to the gateway's own endpoints): origins `CORS_ORIGINS`,
methods `GET, POST, PUT, PATCH, DELETE, OPTIONS`, headers `*`, `allowCredentials: false`, `maxAge: 3600`.
`DedupeResponseHeader=Access-Control-Allow-Origin Access-Control-Allow-Credentials` keeps one value if a service also
sends them. **Services must not add CORS headers.**

## Example

```powershell
$t = (Invoke-RestMethod -Method Post http://localhost:8180/realms/medilink/protocol/openid-connect/token `
      -Body @{grant_type='password';client_id='medilink-frontend';username='hospital';password='hospital'}).access_token
Invoke-RestMethod http://localhost:8080/api/requests/urgent -Headers @{Authorization="Bearer $t"}
```

```bash
curl -H "Authorization: Bearer <token>" http://localhost:8080/api/requests/urgent
curl http://localhost:8080/api/public/needs/summary   # public, no token
```

## Tests

`.\mvnw.cmd verify` runs the gateway with WireMock as the downstream services (Spring Cloud simple discovery for
`lb://`) and a test JWT decoder: route forwarding (path, query, `Authorization` intact), 401 / 403, platform health,
CORS preflight and header dedupe, `/api/public/**` forwarded without a token (+ its CORS preflight, POST → 401),
docs rewrite, Swagger config, 503 ProblemDetail (not registered and connection
refused), and the `dev` profile static routes.

## Integration snippets

**docker-compose.yml**:
```yaml
  api-gateway:
    build: ./api-gateway
    ports: ["8080:8080"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      CORS_ORIGINS: http://localhost:3000,http://localhost:5173
    depends_on: [eureka-server, keycloak]
```

**Adding a service route** (`application.yml`):
```yaml
        - id: stock-service
          uri: ${medilink.services.stock-service}     # lb://stock-service by default
          predicates:
            - Path=/api/stocks/**
        - id: stock-service-docs
          uri: ${medilink.services.stock-service}
          predicates:
            - Path=/stock-service/v3/api-docs
          filters:
            - RewritePath=/stock-service/v3/api-docs, /v3/api-docs
```
plus `medilink.services.<name>: lb://<name>`, its `dev` URL in `application-dev.yml`, and a `springdoc.swagger-ui.urls` entry.

**Frontend**: call `http://localhost:8080/api/...` with `Authorization: Bearer <keycloak token>`.

**CI**: run `mvn -B verify` in `api-gateway/`. Java 17 is enough, no services needed.
