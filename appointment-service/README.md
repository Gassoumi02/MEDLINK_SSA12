# MediLink — Appointment Service

Donation slots booked by donors who were notified by Matching. Port **8083**, MySQL, Eureka name **`appointment-service`**.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | nothing (H2 in MySQL mode, no Eureka, **no security**). Matching is unreachable unless `MATCHING_SERVICE_URL` is set, so bookings answer the 503 fallback. No ownership check (security off). User and Donation are unreachable unless `USER_SERVICE_URL` / `DONATION_SERVICE_URL` are set, so a complete with `recordDonation:true` answers `recorded:false` |
| default | `.\mvnw.cmd spring-boot:run` | MySQL `localhost:3306/medilink_appointments` (medilink/medilink), Eureka `:8761`, Keycloak `:8180`, matching-service registered in Eureka |
| `docker` | set by the Dockerfile | compose hosts `mysql-appointment`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify` (H2 + WireMock, no Docker needed).

- Swagger UI: http://localhost:8083/swagger-ui.html
- Health: http://localhost:8083/actuator/health
- H2 console (dev only): http://localhost:8083/h2-console, JDBC URL `jdbc:h2:mem:medilink_appointments`, user `sa`

### Configuration

| Property | Env var | Default |
| --- | --- | --- |
| `spring.datasource.url` | `DB_URL` | `jdbc:mysql://localhost:3306/medilink_appointments?createDatabaseIfNotExist=true` (docker: host `mysql-appointment`) |
| `spring.datasource.username` / `password` | `DB_USERNAME` / `DB_PASSWORD` | `medilink` / `medilink` |
| `medilink.clients.matching-service-url` | `MATCHING_SERVICE_URL` | blank = Eureka lookup of `matching-service`; a URL bypasses Eureka (tests, stubs) |
| `medilink.clients.user-service-url` | `USER_SERVICE_URL` | blank = Eureka lookup of `user-service`. Used for `GET /api/users/me` (ownership rule) and `GET /api/users/{id}` (blood group on complete) |
| `medilink.clients.donation-service-url` | `DONATION_SERVICE_URL` | blank = Eureka lookup of `donation-service`. Used for `POST /api/donations` on complete with `recordDonation:true` |
| `medilink.ownership.cache-ttl` | `OWNERSHIP_CACHE_TTL` | `5m`: how long a donor's MediLink id (from `/api/users/me`) is cached per JWT `sub` |
| `medilink.clients.timeout` | - | `3s` Resilience4j time limiter of every Feign call, except Donation `POST /api/donations` |
| `medilink.clients.donation-timeout` | `DONATION_TIMEOUT` | `10s`: Feign read timeout of the Donation client and time limiter of `POST /api/donations` (instance `DonationClientrecordNewDonation`) |
| `medilink.appointments.slot-capacity` | `SLOT_CAPACITY` | `2` BOOKED appointments per site and slot |
| `medilink.appointments.time-zone` | `APPOINTMENTS_TIME_ZONE` | `Africa/Tunis` (slot times are local wall-clock times) |
| `medilink.security.enabled` | `SECURITY_ENABLED` | `true` (`false` also turns the ownership rule off) |
| `eureka.client.service-url.defaultZone` | `EUREKA_URL` | `http://localhost:8761/eureka/` |
| issuer / JWK set | `KEYCLOAK_ISSUER_URI` / `KEYCLOAK_JWK_SET_URI` | `http://localhost:8180/realms/medilink` / docker: `http://keycloak:8080/...` |

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/appointments` | donor (for himself), admin | Book a slot. 201 + `Location`. 400 bad slot, 403 another donor's id, 409 not notified / duplicate / slot full, 503 Matching or User down |
| GET | `/api/appointments/{id}` | authenticated | 404 if unknown |
| GET | `/api/appointments/donor/{donorId}` | authenticated (a donor: only his own) | newest slot first. 403 another donor's id, 503 User down |
| GET | `/api/appointments/site/{siteId}?date=2026-11-24` | hospital, pharmacy, admin | all appointments of a site (oldest slot first), or one day |
| GET | `/api/appointments/site/{siteId}/slots?date=2026-11-24` | authenticated | the 16 slots 08:00–16:00 with places left. No date = today |
| PATCH | `/api/appointments/{id}/cancel` | donor (his own appointment), admin | BOOKED → CANCELLED, else 409. 403 another donor's appointment, 503 User down |
| PATCH | `/api/appointments/{id}/complete` | hospital, admin | BOOKED → COMPLETED, else 409. Optional body `{"recordDonation":true,"quantity":1}` also records the donation (see below) |
| PATCH | `/api/appointments/{id}/no-show` | hospital, admin | BOOKED → NO_SHOW, else 409 |

Errors use RFC 7807 `ProblemDetail` (`title`, `detail`, and `errors` per field for validation).

### Ownership rule (a donor acts only for himself)
Applies to `POST /api/appointments` (body `donorId`), `GET /api/appointments/donor/{donorId}` and
`PATCH /api/appointments/{id}/cancel` (the appointment's `donorId`).
- When the caller has `ROLE_DONOR` and not `ROLE_ADMIN`, Appointment calls User `GET /api/users/me` (Feign, the caller's
  token is relayed) to get his MediLink user id, and caches it per JWT `sub` for `medilink.ownership.cache-ttl` (5 min).
- The donorId must be that id, else **403**:
  ```json
  {"type":"about:blank","title":"Forbidden","status":403,"detail":"You can only act for your own donor profile","instance":"/api/appointments"}
  ```
  A donor account with no MediLink profile (User answers 404 to `/me`, e.g. `newdonor`) gets the same 403.
- User down (fallback: 5xx, timeout, connection refused, circuit open) → **503**
  `{"title":"User service unavailable","detail":"User service unavailable"}`. Nothing is saved.
- Hospital, pharmacy and admin callers are not checked (no call to User). With `medilink.security.enabled=false` (dev) the check is skipped.
- For cancel, an unknown id is still 404 (checked before ownership).

### Booking rules (checked in this order, after the ownership rule)
1. `slotStart` is on a 30-minute boundary (`:00` or `:30`, no seconds), starts between **08:00 and 15:30** (opening hours 08:00–16:00) and is **in the future** → else **400** `Invalid slot`.
2. The donor has no other **BOOKED** appointment for the same request → else **409** `Duplicate booking`.
3. The site has fewer than `slot-capacity` (default 2) **BOOKED** appointments in that slot → else **409** `Slot full`.
4. Matching `GET /api/matching/{requestId}/donors/{donorId}/notified`:
   - `notified:false` → **409** `Donor {id} was not notified for request {requestId}`
   - Matching down / error / timeout / circuit open (Resilience4j fallback) → **503** `Booking refused: matching service unavailable, please try again later`. Nothing is saved.

Cancelled, completed and no-show appointments free their place. "Now" comes from a `java.time.Clock` bean in `Africa/Tunis`, so tests use a fixed clock.

### Complete — records the donation
`PATCH /api/appointments/{id}/complete` (hospital, admin) takes an optional body:
```json
{"recordDonation":true,"quantity":1}
```
`quantity` is 1..10 (default 1; 0 or 11 → 400). **No body, or `recordDonation` false/missing: only the status changes, no remote call,
and the response is the plain appointment JSON (no `donation` field)**, exactly as before.

With `recordDonation:true`, in this order:
1. The appointment becomes **COMPLETED** in its own transaction, committed before any remote call. An unknown id (404) or an
   appointment that is not BOOKED (409) stops here, and nothing is sent to Donation.
2. The donor's `bloodGroup` is read from User `GET /api/users/{donorId}`.
3. Donation `POST /api/donations` is called with `{donorId, siteId, bloodGroup, quantity, requestId, appointmentId}` (the hospital's token is relayed).

The response is the appointment JSON plus a `donation` object. The appointment is COMPLETED in every case, and the status is 200:
```json
{"id":12,"donorId":5,"requestId":"demo-o-neg-charles-nicolle","siteId":2,"slotStart":"2026-11-24T09:00:00","slotEnd":"2026-11-24T09:30:00","status":"COMPLETED","notes":null,"createdAt":"...","updatedAt":"...",
 "donation":{"recorded":true,"donationId":"66ed906c-1511-4f0a-9ea4-f0c26a475999","stockUpdated":true}}
```
When the donation can't be recorded, `donation` is `{"recorded":false,"reason":"..."}`:

| Case | `reason` |
| --- | --- |
| Donation answers 409 (donor gave less than 56 days ago) or another 4xx | Donation's ProblemDetail `detail`, e.g. `Donor 6 is not eligible until 2026-12-29` |
| Donation down or too slow (5xx, timeout, connection refused, circuit open) and the history check shows no donation for this appointment | `Donation service unavailable` |
| Donation down or too slow, and the history check fails too | `Donation service unavailable, the donation may still have been recorded; check the donor's history` |
| User down while reading the blood group | `User service unavailable: blood group of donor 5 unknown` (Donation is not called) |
| User answers 404 for the donor | `Donor 5 not found in the user service` |
| The donor has no blood group | `Donor 5 has no blood group` |

**Slow Donation.** Donation saves to Elasticsearch, then calls Stock synchronously, which can take more than 3 s on a cold
or idle stack. So the Donation client has its own read timeout and its own Resilience4j time limiter (instance
`DonationClientrecordNewDonation`), both `medilink.clients.donation-timeout` / `DONATION_TIMEOUT` (default **10 s**).
The other calls (Matching, User, the Donation history lookup) keep the 3 s time limiter.

**Reconciliation.** If the record call still fails with anything but a 4xx (timeout, 5xx, connection error), the donation may have been
saved anyway. Before answering, Appointment reads the donor's history, Donation `GET /api/donations/donor/{donorId}` (newest first),
and looks for a donation whose `appointmentId` is this appointment:
- found → `recorded:true` with its id and `stockUpdated`, plus a note:
  ```json
  "donation":{"recorded":true,"donationId":"66ed906c-...","stockUpdated":true,"note":"confirmed after a slow response"}
  ```
- not found → `recorded:false`, `Donation service unavailable` (it really wasn't recorded);
- the lookup fails as well → `recorded:false`, `Donation service unavailable, the donation may still have been recorded; check the donor's history`.

A 4xx (e.g. 409 not eligible) is a definite answer and is not reconciled.

Since the appointment is already COMPLETED, a donation that wasn't recorded is not retried by Appointment: the hospital records it
with Donation `POST /api/donations` directly (with `appointmentId`) once the cause is fixed. `stockUpdated:false` only means
Donation saved the donation but Stock was down; Donation retries it on its own.

### JSON

`POST /api/appointments`
```json
{"donorId":5,"requestId":"demo-o-neg-charles-nicolle","siteId":2,"slotStart":"2026-11-24T09:00:00","notes":"first donation"}
```
Response 201 (also the shape of every GET/PATCH; complete with `recordDonation:true` adds a `donation` object):
```json
{"id":1,"donorId":5,"requestId":"demo-o-neg-charles-nicolle","siteId":2,"slotStart":"2026-11-24T09:00:00","slotEnd":"2026-11-24T09:30:00","status":"BOOKED","notes":"first donation","createdAt":"2026-11-23T09:12:00Z","updatedAt":"2026-11-23T09:12:00Z"}
```
`GET /api/appointments/site/2/slots?date=2026-11-24`
```json
[{"start":"2026-11-24T08:00:00","end":"2026-11-24T08:30:00","remaining":2},
 {"start":"2026-11-24T08:30:00","end":"2026-11-24T09:00:00","remaining":2},
 {"start":"2026-11-24T09:00:00","end":"2026-11-24T09:30:00","remaining":1}, "...",
 {"start":"2026-11-24T15:30:00","end":"2026-11-24T16:00:00","remaining":2}]
```
Past slots report `remaining: 0`.

503 when Matching is down:
```json
{"type":"about:blank","title":"Matching service unavailable","status":503,"detail":"Booking refused: matching service unavailable, please try again later","instance":"/api/appointments"}
```

## Call to Matching (OpenFeign + Resilience4j)

```java
@FeignClient(name = "matching-service", url = "${medilink.clients.matching-service-url:}",
        fallbackFactory = MatchingClientFallbackFactory.class)
public interface MatchingClient {
    @GetMapping("/api/matching/{requestId}/donors/{donorId}/notified")
    NotifiedResponse notified(@PathVariable String requestId, @PathVariable Long donorId);
}
```
Expected answer (always 200): `{"requestId":"demo-o-neg-charles-nicolle","donorId":5,"notified":true}`.
- Feign timeouts: connect 2 s, read 3 s. Default circuit breaker + 3 s time limiter.
- The fallback returns `notified = null` ("unknown"), which the service turns into the 503 above. Any non-2xx answer from Matching counts as unavailable.
- `TokenRelayInterceptor` copies the caller's `Authorization` header onto the call, so Matching sees the donor's JWT.
  The time limiter runs calls on a worker thread, so the circuit breaker uses `RequestContextExecutorService`,
  which hands the caller's request attributes to that thread.

## Calls to User and Donation
```java
@FeignClient(name = "user-service", url = "${medilink.clients.user-service-url:}",
        fallbackFactory = UserClientFallbackFactory.class)
public interface UserClient {
    @GetMapping("/api/users/me")        UserDto me();                       // ownership rule
    @GetMapping("/api/users/{id}")      UserDto byId(@PathVariable Long id); // blood group on complete
}

@FeignClient(name = "donation-service", url = "${medilink.clients.donation-service-url:}",
        configuration = DonationFeignConfig.class, fallbackFactory = DonationClientFallbackFactory.class)
public interface DonationClient {
    @PostMapping("/api/donations")                DonationDto record(@RequestBody NewDonation donation);
    @GetMapping("/api/donations/donor/{donorId}") List<DonationDto> byDonor(@PathVariable Long donorId); // reconciliation
}
```
- Same circuit breaker and token relay as Matching. A 4xx answer (404 unknown profile, 409 donor not eligible)
  reaches the fallback but does not count towards opening the circuit.
- Timeouts: User like Matching (connect 2 s, read 3 s, 3 s time limiter). Donation client: read timeout
  `medilink.clients.donation-timeout` (10 s); time limiter 10 s for `record`, the 3 s default for the history call. The read timeout comes from a `FeignBuilderCustomizer`
  in `DonationFeignConfig` (Donation client only, applied after the `client.config.default` properties); the time limiter from
  a specific Resilience4j configuration of the instance `DonationClientrecordNewDonation` in `FeignConfig`.
- `UserClientFallbackFactory`: 404 → `UserNotFoundException` (no profile: 403 for the ownership rule), anything else →
  `UserServiceUnavailableException` (503 for the ownership rule, `recorded:false` on complete).
- `DonationClientFallbackFactory`: 4xx → `DonationRejectedException` carrying Donation's `detail`, anything else →
  `DonationUnavailableException` (which triggers the reconciliation). The history call throws `DonationUnavailableException` on any failure.

## Tests (`.\mvnw.cmd verify`)
- `AppointmentServiceTest`: every booking rule (future, boundary, hours, capacity, duplicate, not notified, Matching down), every status transition, slots,
  and where the ownership check happens (book and the donor list check the given id before anything else, cancel checks the appointment's donor).
- `OwnershipGuardTest`: own id, other id, no profile, User down, admin/hospital/pharmacy bypass, security off, cache per `sub` and its 5-minute expiry.
- `AppointmentCompletionServiceTest`: no body / `recordDonation:false` → no remote call; recorded; quantity default; Donation 409 → reason;
  Donation down; reconciliation (found → `recorded:true` + note, not found, lookup failed → "may still have been recorded", 409 not reconciled);
  User down / 404 / no blood group; a non-BOOKED appointment calls nobody.
- `AppointmentControllerTest` (`@WebMvcTest`): 401 without token and 403 per role on each endpoint, error mapping, ownership 403/503 ProblemDetails,
  complete response shapes (no body = old shape, `donation` object), quantity validation.
- `AppointmentRepositoryTest` (`@DataJpaTest`, H2 MySQL mode).
- `MatchingClientIntegrationTest` (`@SpringBootTest` + WireMock as Matching): notified=true → 201 and token relayed, notified=false → 409, Matching 500 / connection reset / 404 → 503.
- `OwnershipAndCompletionIntegrationTest` (`@SpringBootTest`, security on with a stub `JwtDecoder`, WireMock as User, Donation and Matching):
  donor books / lists / cancels for himself → OK (token relayed to `/me`, cached), for another donor → 403, no profile → 403,
  User 500 or connection reset → 503, admin and hospital bypass; complete with `recordDonation` → donation recorded (exact body, token relayed),
  Donation 409 → `recorded:false` with Donation's detail, Donation 500 + empty history → `recorded:false` "Donation service unavailable",
  connection reset on both calls → `recorded:false` "may still have been recorded", the appointment still COMPLETED,
  Donation answering after 4 s → `recorded:true` (within the 10 s Donation limit, beyond the 3 s default),
  User down → `recorded:false` without calling Donation, no body → no remote call, completing twice → 409 without remote call.
- `DonationTimeoutIntegrationTest` (`@SpringBootTest`, `donation-timeout=1s`, WireMock delay 2.5 s, i.e. beyond the Donation limit but
  below the 3 s default, which proves the specific time limiter): history holds the donation → `recorded:true` with the note;
  history 500 → `recorded:false` "may still have been recorded".

## Integration snippets

**docker-compose.yml** (Omar):
```yaml
  mysql-appointment:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: medilink_appointments
      MYSQL_USER: medilink
      MYSQL_PASSWORD: medilink
      MYSQL_ROOT_PASSWORD: root
    ports: ["3306:3306"]
    volumes: [mysql-appointment-data:/var/lib/mysql]
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 10s
      retries: 10

  appointment-service:
    build: ./appointment-service
    ports: ["8083:8083"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      # optional: bypass Eureka (e.g. a WireMock stub). Blank = Eureka lookup.
      # MATCHING_SERVICE_URL: http://matching-service:8086
      # USER_SERVICE_URL: http://user-service:8081
      # DONATION_SERVICE_URL: http://donation-service:8085
      # DONATION_TIMEOUT: 10s   # read timeout + time limiter of POST /api/donations
      # OWNERSHIP_CACHE_TTL: 5m
    depends_on:
      mysql-appointment: { condition: service_healthy }
      eureka-server: { condition: service_started }
      keycloak: { condition: service_started }
```

**api-gateway application.yml** (Omar):
```yaml
        - id: appointment-service
          uri: lb://appointment-service
          predicates:
            - Path=/api/appointments/**
        - id: appointment-service-docs
          uri: lb://appointment-service
          predicates:
            - Path=/appointment-service/v3/api-docs
          filters:
            - RewritePath=/appointment-service/v3/api-docs, /v3/api-docs
```

**CI** (Aziz): run `mvn -B verify` in `appointment-service/`. Java 17 is enough, no services needed.
