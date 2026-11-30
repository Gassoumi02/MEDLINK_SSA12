# MediLink — Request Service

Blood requests published by hospitals and pharmacies. Port **8082**, MongoDB (collection `blood_requests`), Eureka name **`request-service`**.
Calls the User service (OpenFeign + Resilience4j) to check that the site exists and to copy its name and position.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | nothing: embedded MongoDB (Flapdoodle, 7.0.14, downloaded once to `~/.embedmongo`), no Eureka, **no security** |
| default | `.\mvnw.cmd spring-boot:run` | MongoDB `localhost:27017/medilink_requests`, Eureka `:8761`, Keycloak `:8180` |
| `docker` | set by the Dockerfile | compose hosts `mongo-request`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify` (embedded MongoDB + WireMock, no Docker needed).

In `dev` the User service is not reachable (Eureka is off), so new requests are saved as `TO_VERIFY` through the fallback.
To check sites against a local User service: `$env:USER_SERVICE_URL="http://localhost:8081"` before starting.

- Swagger UI: http://localhost:8082/swagger-ui.html
- Health: http://localhost:8082/actuator/health

Environment overrides: `MONGODB_URI`, `EUREKA_URL`, `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_JWK_SET_URI`, `SECURITY_ENABLED`,
`DEMO_DATA_ENABLED`, `USER_SERVICE_URL` (property `medilink.clients.user-service-url`; blank = Eureka lookup of `user-service`).

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/requests` | hospital, pharmacy, admin | 201 + `Location`. Site exists → `OPEN` with site name/position. `exists=false` → **400** `Site {id} not found`. User service down → **201 with `TO_VERIFY`** (no position) |
| GET | `/api/public/needs/summary` | **anyone, no token** | anonymised summary for the welcome page (see below), cached 10 s |
| GET | `/api/requests/urgent` | authenticated | `OPEN` requests, `CRITICAL` > `HIGH` > `NORMAL`, then oldest first |
| GET | `/api/requests/{id}` | authenticated | full document (**for Matching**), 404 if unknown |
| GET | `/api/requests/site/{siteId}` | authenticated | all requests of a site, newest first |
| PATCH | `/api/requests/{id}/status` | hospital, pharmacy, admin | `{"status":"FULFILLED"}`. 409 if `OPEN` is asked for a request with no verified position (use `/verify`) |
| POST | `/api/requests/{id}/verify` | hospital, pharmacy, admin | re-check a `TO_VERIFY` request: exists → `OPEN` + position; not found → `CANCELLED`; User still down → **503**, stays `TO_VERIFY`. 409 if not `TO_VERIFY` |

No token on `/api/requests/**` → 401 (`GET /api/public/**` is the only open API path; other methods on it → 401); a donor (or a token without role) on a write endpoint → 403.
Errors use RFC 7807 `ProblemDetail` (`title`, `detail`, and `errors` per field for validation).

Statuses: `OPEN`, `TO_VERIFY`, `FULFILLED`, `CANCELLED`. Urgency: `CRITICAL`, `HIGH`, `NORMAL`.
Blood groups are written `A+ A- B+ B- AB+ AB- O+ O-` (`O_NEG` is also accepted).

### Examples

`POST /api/requests`
```json
{"siteId":2,"bloodGroup":"O-","quantity":4,"urgency":"CRITICAL","notes":"Hémorragie post-partum","neededBy":"2026-11-24T08:00:00Z"}
```
`notes` and `neededBy` (ISO-8601 instant) are optional; `quantity` ≥ 1.

`GET /api/requests/demo-o-neg-charles-nicolle`
```json
{"id":"demo-o-neg-charles-nicolle","siteId":2,"siteName":"Hôpital Charles Nicolle","latitude":36.8024,"longitude":10.1625,
 "bloodGroup":"O-","quantity":4,"urgency":"CRITICAL","status":"OPEN","notes":"Hémorragie post-partum, besoin immédiat de 4 poches O-",
 "neededBy":null,"createdAt":"2026-11-23T12:31:31.073Z","updatedAt":"2026-11-23T12:31:31.073Z"}
```

Created while the User service is down (201):
```json
{"id":"6b04322c32c57f09291e3712","siteId":2,"siteName":null,"latitude":null,"longitude":null,"bloodGroup":"O-","quantity":3,
 "urgency":"HIGH","status":"TO_VERIFY","notes":"dev test","neededBy":null,"createdAt":"...","updatedAt":"..."}
```

Unknown site (400):
```json
{"type":"about:blank","title":"Invalid site","status":400,"detail":"Site 99 not found","instance":"/api/requests"}
```

`POST /api/requests/{id}/verify` while the User service is still down (503):
```json
{"type":"about:blank","title":"User service unavailable","status":503,"detail":"Site 2 can't be verified now: user service unavailable, request ... stays TO_VERIFY"}
```

### Public needs summary (welcome page)

`GET /api/public/needs/summary`, no token (call it without an `Authorization` header: an invalid token is still 401):
```json
{"updatedAt":"2026-11-29T10:00:00Z","openNeeds":3,"byBloodGroup":{"O-":2,"A+":1},
 "hospitals":[
  {"siteName":"Hôpital Charles Nicolle","latitude":36.8024,"longitude":10.1625,
   "needs":[{"bloodGroup":"O-","urgency":"CRITICAL","units":4}]},
  {"siteName":"Hôpital Abderrahmen Mami","latitude":36.8625,"longitude":10.1956,
   "needs":[{"bloodGroup":"O-","urgency":"HIGH","units":3},{"bloodGroup":"A+","urgency":"NORMAL","units":2}]}]}
```
- Only `OPEN` requests that have a position (`TO_VERIFY`, `FULFILLED`, `CANCELLED` and position-less ones are left out).
- Only the public institution's name and position, and per need group, urgency and units. **Never** ids, site ids,
  notes, deadlines, statuses or contacts.
- `openNeeds` and `byBloodGroup` count needs (requests), not units; `byBloodGroup` is sorted by count.
- Grouped by site. Sites: most urgent need first (`CRITICAL` > `HIGH` > `NORMAL`), then most units in total, then name.
  Needs inside a site: urgency, then most units.
- Computed at most once every 10 s (in-memory timestamped cache in `PublicNeedsService`); `Cache-Control: max-age=10, public`.

## Calls to the User service

```java
@FeignClient(name = "user-service", url = "${medilink.clients.user-service-url:}", fallbackFactory = UserClientFallbackFactory.class)
public interface UserClient {
    @GetMapping("/api/users/sites/{id}/exists")
    SiteCheck siteExists(@PathVariable("id") Long id);
}
```
- Circuit breaker: `spring.cloud.openfeign.circuitbreaker.enabled=true`, Resilience4j default config (window 10, 50 % failures,
  10 s open), time limiter 3 s; Feign connect/read timeouts 2 s / 3 s.
- Fallback: any failure (connection refused, 5xx, timeout, open circuit) returns `SiteCheck.unavailable(id)`, never an error;
  the service turns it into `TO_VERIFY` (POST) or 503 (verify).
- Token relay: `TokenRelayInterceptor` copies the caller's `Authorization` header onto Feign calls. The circuit breaker runs calls
  on its own threads, so `FeignConfig` gives it an executor that carries the request and security context over.

## Demo data
Loaded at start-up when the collection is empty (`DEMO_DATA_ENABLED=false` to skip):
- `demo-o-neg-charles-nicolle`: CRITICAL, 4 × O-, site 2 Hôpital Charles Nicolle (36.8024, 10.1625), `OPEN`.
- `demo-a-pos-abderrahmen-mami`: NORMAL, 2 × A+, site 3 Hôpital Abderrahmen Mami (36.8625, 10.1956), `OPEN`.

Site ids and positions match the User service demo data.

## Tests
`.\mvnw.cmd verify`:
- `BloodRequestServiceTest`: business rules (OPEN / 400 / TO_VERIFY, urgent order, status, verify paths).
- `BloodRequestControllerTest` (`@WebMvcTest`): 401 without token, 403 for donors, allowed roles, ProblemDetail errors.
- `PublicNeedsServiceTest`: only OPEN with a position, grouping and sort, empty summary, 10 s cache (no second repository call, refresh after 10 s).
- `PublicNeedsControllerTest` (`@WebMvcTest`, real service): 200 without token + spec JSON shape, no ids/notes in the JSON,
  cache across two HTTP calls, `/api/requests/**` still 401, POST on the public path → 401.
- `BloodRequestRepositoryTest` (`@DataMongoTest`): real embedded MongoDB, queries, demo data.
- `UserServiceIntegrationTest` (`@SpringBootTest` + WireMock): User happy path + token relay, `exists=false` → 400,
  User 500 / connection reset / too slow / open circuit → `TO_VERIFY`, verify 503 then OPEN, verify → CANCELLED.
- `ClientUnitTest`: fallback, token relay, context propagation to the circuit-breaker thread.

The first run downloads MongoDB 7.0.14 for Flapdoodle (needs internet once).

## Integration snippets

**docker-compose.yml** (Omar):
```yaml
  mongo-request:
    image: mongo:7.0
    ports: ["27017:27017"]
    volumes: [mongo-request-data:/data/db]

  request-service:
    build: ./request-service
    ports: ["8082:8082"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      # USER_SERVICE_URL: http://user-service:8081   # optional, bypasses Eureka
    depends_on: [mongo-request, eureka-server, keycloak, user-service]

volumes:
  mongo-request-data:
```

**api-gateway application.yml** (Omar):
```yaml
        - id: request-service
          uri: lb://request-service
          predicates:
            - Path=/api/requests/**
        - id: request-service-public      # open: permit GET /api/public/** in the gateway SecurityConfig
          uri: lb://request-service
          predicates:
            - Path=/api/public/**
        - id: request-service-docs
          uri: lb://request-service
          predicates:
            - Path=/request-service/v3/api-docs
          filters:
            - RewritePath=/request-service/v3/api-docs, /v3/api-docs
```

**Matching** reads `GET /api/requests/{id}` (status must be `OPEN` with `latitude`/`longitude`):
```java
@FeignClient(name = "request-service", url = "${medilink.clients.request-service-url:}", fallbackFactory = ...)
public interface RequestClient {
    @GetMapping("/api/requests/{id}")
    BloodRequest getById(@PathVariable("id") String id);
}
```

**CI** (Aziz): run `mvn -B verify` in `request-service/`. Java 17 and internet access (first MongoDB download) are enough, no services needed.
