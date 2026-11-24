# MediLink — Matching Service

Finds the compatible, eligible donors for a blood request, nearest first, and sends each one an in-app alert.
Port **8086**, Redis, Eureka name **`matching-service`**.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | nothing: in-memory store, no Eureka, **no security**. Calls Request `:8082`, User `:8081`, Donation `:8085` on localhost, and falls back when one is down |
| default | `.\mvnw.cmd spring-boot:run` | Redis `localhost:6379`, Eureka `:8761`, Keycloak `:8180` (other services found through Eureka) |
| `docker` | set by the Dockerfile | compose hosts `redis-matching`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify` (WireMock + in-memory store, no Docker, no Redis).

- Swagger UI: http://localhost:8086/swagger-ui.html
- Health: http://localhost:8086/actuator/health

### Configuration

| Property | Env var | Default | Notes |
| --- | --- | --- | --- |
| `medilink.clients.request-service-url` | `REQUEST_SERVICE_URL` | blank | blank = Eureka lookup of `request-service`. A URL bypasses Eureka |
| `medilink.clients.user-service-url` | `USER_SERVICE_URL` | blank | same, for `user-service` (donors for the matching, and `GET /api/users/me` for the ownership rule) |
| `medilink.clients.donation-service-url` | `DONATION_SERVICE_URL` | blank | same, for `donation-service`. Point it at a WireMock stub while Donation is not built |
| `spring.data.redis.host` / `.port` | `REDIS_HOST` / `REDIS_PORT` | `localhost` (`redis-matching` in docker) / `6379` | |
| `medilink.store` | `MATCH_STORE` | `redis` | `memory` = in-memory store (dev, tests) |
| `medilink.store-ttl` | `MATCH_TTL` | `7d` | TTL of Redis keys |
| `medilink.security.enabled` | `SECURITY_ENABLED` | `true` | `false` also turns the ownership rule off |
| `medilink.ownership.cache-ttl` | `OWNERSHIP_CACHE_TTL` | `5m` | how long a donor's MediLink id (from `GET /api/users/me`) is cached per JWT `sub` |
| | `EUREKA_URL`, `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_JWK_SET_URI` | | as in user-service |

In `dev` the three client URLs default to `http://localhost:8082`, `:8081` and `:8085`.

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/matching/{requestId}?limit=10` | hospital, pharmacy, admin | runs the matching, 200 `MatchResult`. `limit` 1..100 (400 otherwise) |
| GET | `/api/matching/{requestId}/donors` | authenticated | latest stored `MatchResult`, 404 if never matched |
| GET | `/api/matching/donor/{donorId}/alerts` | authenticated (a donor: only his own) | the donor's alerts, newest first, `[]` if none. See *Ownership rule* |
| PATCH | `/api/matching/donor/{donorId}/alerts/{alertId}/read` | authenticated (a donor: only his own) | marks the alert read, returns it. 404 if the donor has no such alert. See *Ownership rule* |
| GET | `/api/matching/{requestId}/donors/{donorId}/notified` | authenticated | **for Appointment**, always 200 |

Errors use RFC 7807 `ProblemDetail` (`title`, `detail`).

### Ownership rule (a donor acts only for himself)
Applies to `GET /api/matching/donor/{donorId}/alerts` and `PATCH /api/matching/donor/{donorId}/alerts/{alertId}/read`.
- When the caller has `ROLE_DONOR` and not `ROLE_ADMIN`, Matching calls User `GET /api/users/me` (Feign, the caller's
  token is relayed) to get his MediLink user id, and caches it per JWT `sub` for `medilink.ownership.cache-ttl` (5 min).
- The path `donorId` must be that id, else **403**:
  ```json
  {"type":"about:blank","title":"Forbidden","status":403,"detail":"You can only act for your own donor profile","instance":"/api/matching/donor/6/alerts"}
  ```
  A donor account with no MediLink profile (User answers 404 to `/me`, e.g. `newdonor`) gets the same 403.
- User down (fallback: 5xx, timeout, connection refused, circuit open) → **503** `{"title":"User service unavailable","detail":"User service unavailable"}`.
- Hospital, pharmacy and admin callers are not checked (no call to User). With `medilink.security.enabled=false` (dev) the check is skipped.

### What `POST /api/matching/{requestId}` does
1. Gets the request from Request (`GET /api/requests/{id}`).
   Unknown → **404**. Status not `OPEN`, or no position yet (e.g. `TO_VERIFY`) → **409**.
   Request down → **503** `"Matching postponed: request service unavailable"`.
2. Works out the compatible donor groups and gets the donors from User (`GET /api/users/donors?bloodGroups=...`).
   User down → **503** `"Matching postponed: user service unavailable"`.
3. Ranks the donors by Haversine distance from the request's position, nearest first, then asks Donation
   (`GET /api/donations/donor/{id}/eligibility`) for each one in that order until `limit` eligible donors are found.
   Not eligible → skipped. Unknown to Donation (404) → skipped.
   **Donation down → no donor is proposed**: `donors: []`, `alertsSent: 0` and
   `warning: "Donation service unavailable: no donor proposed until it is back"` (200).
4. Stores the result (replacing any previous one) and creates one alert per proposed donor.
   **Idempotent**: a donor already alerted for this request isn't alerted again, and the existing alert (and its `read` flag) is kept.
   `alertsSent` counts the alerts created by this run, so a re-run gives `0` for donors already alerted.

### Compatibility (recipient ← donor groups)

| Recipient | Can receive from |
| --- | --- |
| O− | O− |
| O+ | O+, O− |
| A− | A−, O− |
| A+ | A+, A−, O+, O− |
| B− | B−, O− |
| B+ | B+, B−, O+, O− |
| AB− | AB−, A−, B−, O− |
| AB+ | all 8 |

### JSON

`MatchResult` (`POST /api/matching/demo-o-neg-charles-nicolle`, `GET .../donors`):
```json
{"requestId":"demo-o-neg-charles-nicolle","bloodGroup":"O-","compatibleGroups":["O-"],
 "donors":[{"donorId":5,"firstName":"Amira","lastName":"Trabelsi","bloodGroup":"O-","city":"Tunis","distanceKm":1.75},
           {"donorId":6,"firstName":"Youssef","lastName":"Ben Salah","bloodGroup":"O-","city":"Ariana","distanceKm":6.33}],
 "alertsSent":2,"warning":null,"matchedAt":"2026-11-23T10:00:00Z"}
```
With Donation down:
```json
{"requestId":"demo-o-neg-charles-nicolle","bloodGroup":"O-","compatibleGroups":["O-"],"donors":[],"alertsSent":0,
 "warning":"Donation service unavailable: no donor proposed until it is back","matchedAt":"2026-11-23T10:00:00Z"}
```
`Alert` (`GET /api/matching/donor/5/alerts` returns a list of them):
```json
{"id":"0b6c9c8e-4c1d-4d43-9a43-9d2a4d1f3a10","requestId":"demo-o-neg-charles-nicolle","donorId":5,"siteId":2,
 "siteName":"Hôpital Charles Nicolle","bloodGroup":"O-","urgency":"CRITICAL","distanceKm":1.75,
 "createdAt":"2026-11-23T10:00:00Z","read":false}
```
`notified`:
```json
{"requestId":"demo-o-neg-charles-nicolle","donorId":5,"notified":true}
```
503:
```json
{"type":"about:blank","title":"Matching postponed","status":503,
 "detail":"Matching postponed: request service unavailable","instance":"/api/matching/demo-o-neg-charles-nicolle"}
```

## Design notes
- **Feign + Resilience4j**: three clients (`RequestClient`, `UserClient` (donors + `/me`), `DonationClient`), each with a fallback factory.
  A fallback never throws: it returns a `ResponseEntity` with 404 (the cause was a 404) or 503 (anything else:
  5xx, timeout, connection refused), and `MatchingService` turns it into the behaviour above.
  Feign timeouts: 2 s connect, 3 s read. Default circuit breaker with a 3 s time limiter. A 404 isn't counted as a failure.
- **Token relay**: `TokenRelayInterceptor` copies the incoming `Authorization` header onto every Feign call.
  The time limiter runs calls on a worker thread, so the circuit breaker uses `RequestContextExecutorService`,
  which hands the caller's request attributes to that thread.
- **Storage** (`MatchStore`): `RedisMatchStore` (default) or `InMemoryMatchStore` (`medilink.store=memory`). Redis keys, 7-day TTL:
  - `match:{requestId}`: string, the `MatchResult` JSON
  - `alerts:donor:{donorId}`: hash, field = `requestId`, value = the `Alert` JSON. `HSETNX` gives one alert per (request, donor).
- `notified` is true when the donor has an alert for the request.
- Distances are rounded to 2 decimals. Ties are broken by donor id.

## Integration snippets

**docker-compose.yml** (Omar):
```yaml
  redis-matching:
    image: redis:7-alpine
    ports: ["6379:6379"]

  matching-service:
    build: ./matching-service
    ports: ["8086:8086"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      # Optional: while donation-service isn't built, point to a WireMock stub instead of Eureka
      # DONATION_SERVICE_URL: http://donation-stub:8080
    depends_on: [redis-matching, eureka-server, keycloak]
```

**api-gateway application.yml** (Omar):
```yaml
        - id: matching-service
          uri: lb://matching-service
          predicates:
            - Path=/api/matching/**
        - id: matching-service-docs
          uri: lb://matching-service
          predicates:
            - Path=/matching-service/v3/api-docs
          filters:
            - RewritePath=/matching-service/v3/api-docs, /v3/api-docs
```

**Appointment** (OpenFeign):
```java
@FeignClient(name = "matching-service", url = "${medilink.clients.matching-service-url:}",
        fallbackFactory = MatchingClientFallbackFactory.class)
public interface MatchingClient {
    @GetMapping("/api/matching/{requestId}/donors/{donorId}/notified")
    Notified notified(@PathVariable("requestId") String requestId, @PathVariable("donorId") Long donorId);
}
```

**Donation** must expose (Omar):
```
GET /api/donations/donor/{donorId}/eligibility
{"donorId":5,"eligible":true,"lastDonationDate":"2026-06-01","nextEligibleDate":"2026-08-01"}
```

**CI** (Aziz): run `mvn -B verify` in `matching-service/`. Java 17 is enough, no services needed.

## Tests
- `BloodCompatibilityTest`: the table for all 8 recipient groups, universal donor and recipient, Rh rules.
- `GeoDistanceTest`: Haversine, Tunis ↔ Sousse between 115 and 125 km.
- `MatchingServiceTest`: ranking, limit, eligibility, idempotency, and each fallback value (mocked clients).
- `RedisMatchStoreTest`: keys, TTL, HSETNX and JSON, with a mocked `StringRedisTemplate`.
- `MatchingControllerTest` (`@WebMvcTest`): 401 without a token on every endpoint, 403 for a donor on `POST`, Keycloak role mapping, ProblemDetails,
  ownership (another donor's alerts → 403, no profile → 403, User down → 503, hospital/pharmacy/admin not checked).
- `OwnershipGuardTest`: own id, other id, no profile, User down, role bypass, security off, cache per `sub` and its 5-minute expiry.
- `OwnershipIntegrationTest` (`@SpringBootTest`, security on, WireMock as User): a donor reads/marks his own alerts (token relayed,
  one `/me` call thanks to the cache), another donor's → 403, `/me` 404 → 403, User 500 or connection reset → 503, hospital and admin bypass.
- `MatchingIntegrationTest` (`@SpringBootTest` + WireMock for request, user and donation): the happy path with the 4 O− demo donors
  (ranked 5, 6, 7, 15, alerts, `notified=true`, idempotent re-run, token relayed to all three), `+` encoded as `%2B`,
  and the fallbacks: Request 500 or connection reset → 503, User 500 → 503, Donation 500 → no donor plus the warning.
