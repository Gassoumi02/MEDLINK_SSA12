# MediLink — Donation Service

Records blood donations, tells whether a donor can give again, and updates the blood stock. Port **8085**, Elasticsearch, Eureka name **`donation-service`**.

- A donor can give again **56 days** after their last donation (`medilink.donation.min-days-between`).
- Each new donation is sent to **Stock** (`POST /api/stocks/blood/donations`) with OpenFeign and Resilience4j.
- If Stock is down, the donation is still saved with `stockUpdated:false`, and a scheduled job retries it until Stock accepts it.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"` | nothing (in-memory store, no Eureka, **no security**; Stock unreachable, so donations stay `stockUpdated:false`) |
| default | `.\mvnw.cmd spring-boot:run` | Elasticsearch `localhost:9200`, Eureka `:8761`, Keycloak `:8180` |
| `docker` | set by the Dockerfile | compose hosts `elasticsearch-donation`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify`. They use the in-memory store and WireMock, so no Docker or Elasticsearch is needed.

- Swagger UI: http://localhost:8085/swagger-ui.html
- Health: http://localhost:8085/actuator/health

In dev, set `STOCK_SERVICE_URL=http://localhost:8084` to call a stock-service that runs locally.

### Configuration

| Property | Env var | Default |
| --- | --- | --- |
| `spring.elasticsearch.uris` | `ELASTICSEARCH_URIS` | `http://localhost:9200` (docker: `http://elasticsearch-donation:9200`) |
| `medilink.store` | `MEDILINK_STORE` | `elasticsearch` (`memory` in dev and in the tests) |
| `medilink.donation.min-days-between` | `DONATION_MIN_DAYS_BETWEEN` | `56` |
| `medilink.donation.stock-retry-ms` | `STOCK_RETRY_MS` | `30000` (delay between retry runs) |
| `medilink.donation.zone` | `DONATION_ZONE` | `Africa/Tunis` (turns instants into calendar days) |
| `medilink.clients.stock-service-url` | `STOCK_SERVICE_URL` | blank, which means a Eureka lookup of `stock-service`. A URL bypasses Eureka. |
| `medilink.service-auth.enabled` | `SERVICE_AUTH_ENABLED` | `false` (docker: `true`) |
| `medilink.service-auth.token-uri` | `SERVICE_AUTH_TOKEN_URI` | `http://localhost:8180/realms/medilink/protocol/openid-connect/token` (docker: `http://keycloak:8080/...`) |
| `medilink.service-auth.client-id` | `SERVICE_AUTH_CLIENT_ID` | `donation-service` |
| `medilink.service-auth.client-secret` | `SERVICE_AUTH_CLIENT_SECRET` | blank (docker: `donation-service-secret`) |
| `medilink.security.enabled` | `SECURITY_ENABLED` | `true` |
| `medilink.demo-data.enabled` | `DEMO_DATA_ENABLED` | `true` |

Also available: `EUREKA_URL`, `KEYCLOAK_ISSUER_URI` and `KEYCLOAK_JWK_SET_URI`.

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| POST | `/api/donations` | hospital, admin | Returns 201 with `Location`. Returns 409 if the donor is not eligible, 400 for invalid data. Then calls Stock. |
| GET | `/api/donations/donor/{donorId}/eligibility` | authenticated | **Used by Matching** |
| GET | `/api/donations/donor/{donorId}` | authenticated | history, newest first |
| GET | `/api/donations/site/{siteId}` | hospital, pharmacy, admin | newest first |
| GET | `/api/donations/{id}` | authenticated | 404 if unknown |
| GET | `/api/donations/search?bloodGroup=O-&from=2026-01-01&to=2026-12-31&siteId=2` | hospital, admin | Every parameter is optional, and `donorId` and `size` are also accepted. `from` and `to` are inclusive days. Newest first, at most `size` results (default 100, max 1000). |
| GET | `/api/donations/stats/site/{siteId}` | hospital, admin | count per blood group |

Errors use RFC 7807 `ProblemDetail` (`title`, `detail`, plus `errors` per field for validation). Requests with no token get 401, and requests with the wrong role get 403. Lists return at most 1000 rows.

### POST /api/donations
```json
{"donorId":5,"siteId":2,"bloodGroup":"O-","quantity":1,"requestId":"demo-o-neg-charles-nicolle","appointmentId":12,"donatedAt":"2026-11-23T09:30:00Z","notes":"..."}
```
`donorId`, `siteId` and `bloodGroup` are required. `quantity` defaults to 1 (allowed range 1..10), and `donatedAt` defaults to now. A `donatedAt` in the future returns 400. Response (201):
```json
{"id":"66ed906c-1511-4f0a-9ea4-f0c26a475999","donorId":5,"siteId":2,"requestId":"demo-o-neg-charles-nicolle","appointmentId":null,"bloodGroup":"O-","quantity":1,"donatedAt":"2026-11-23T12:43:49.440Z","stockUpdated":false,"stockRetries":0,"notes":null,"createdAt":"2026-11-23T12:43:49.440Z"}
```
A donor who gave less than 56 days before or after the new date gets this 409 response:
```json
{"type":"about:blank","title":"Donor not eligible","status":409,"detail":"Donor 6 is not eligible until 2026-12-29","instance":"/api/donations","nextEligibleDate":"2026-12-29"}
```

### Eligibility (contract for Matching)
`GET /api/donations/donor/6/eligibility` returns:
```json
{"donorId":6,"eligible":false,"lastDonationDate":"2026-11-03","nextEligibleDate":"2026-12-29"}
```
For a donor who never gave blood, both dates are `null` and `eligible` is `true`:
```json
{"donorId":5,"eligible":true,"lastDonationDate":null,"nextEligibleDate":null}
```
The rule is `nextEligibleDate = lastDonationDate + 56 days`, and the donor is eligible from that day on. On day 55 the donor is not eligible; on day 56 they are. Days are counted in `Africa/Tunis`.

### Stats
```json
{"siteId":2,"total":12,"byBloodGroup":{"A+":0,"A-":1,"B+":0,"B-":0,"AB+":0,"AB-":0,"O+":7,"O-":4}}
```
All 8 groups are always listed, in that order. In Elasticsearch this is a `terms` aggregation on `bloodGroup`.

## Call to Stock (OpenFeign + Resilience4j)

```java
@FeignClient(name = "stock-service", url = "${medilink.clients.stock-service-url:}", fallbackFactory = StockClientFallbackFactory.class)
POST /api/stocks/blood/donations   {"donationId":"...","siteId":2,"bloodGroup":"O-","quantity":1}
```
- Feign timeouts are 2 s to connect and 3 s to read. The calls use the default circuit breaker plus a 3 s time limiter (`spring.cloud.openfeign.circuitbreaker.enabled=true`).
- **Fallback**: when Stock is down, slow, returns an error or the circuit is open, the fallback returns "not updated". The donation is still returned as 201 with `stockUpdated:false`, and it never becomes a 500.
- **Retry job** (`@Scheduled`, every `medilink.donation.stock-retry-ms`): sends each `stockUpdated:false` donation again, oldest first, up to 100 per run. A success sets `stockUpdated:true`, and a failure increments `stockRetries`. Stock is idempotent on `donationId`, so retries never count twice. The job never throws.
- **Token relay**: the caller's `Authorization` header is copied onto the Stock call. The circuit breaker thread inherits the request context, so this also works through Resilience4j.
- **No caller (the retry job)**: there is no header to relay. The job uses the service account below if it is configured. Otherwise the call goes out with no `Authorization` header: a secured Stock answers 401, the donation stays pending, and the job logs a warning and keeps running. If Keycloak can't be reached, the result is the same.

## Service account (Keycloak client credentials)

The docker profile turns on `medilink.service-auth`. Each retry gets a token (cached until shortly before it expires) with:
`POST http://keycloak:8080/realms/medilink/protocol/openid-connect/token` with `grant_type=client_credentials`, `client_id=donation-service` and `client_secret=donation-service-secret`.

Add this client to `keycloak/medilink-realm.json` under `"clients"`:
```json
{
  "clientId": "donation-service",
  "name": "Donation service (service account)",
  "enabled": true,
  "publicClient": false,
  "clientAuthenticatorType": "client-secret",
  "secret": "donation-service-secret",
  "serviceAccountsEnabled": true,
  "standardFlowEnabled": false,
  "implicitFlowEnabled": false,
  "directAccessGrantsEnabled": false
}
```
Then add its service-account user, with realm role `admin`, under `"users"`:
```json
{
  "username": "service-account-donation-service",
  "enabled": true,
  "serviceAccountClientId": "donation-service",
  "realmRoles": ["admin"]
}
```
- `admin` is accepted by Stock's `POST /api/stocks/blood/donations`, which allows hospital and admin. `hospital` also works if you want fewer rights.
- Keycloak must run with `KC_HOSTNAME: http://localhost:8180`, so the token's `iss` is the one every service expects even when the token is requested over the compose network.
- Change the secret for anything other than the demo with `SERVICE_AUTH_CLIENT_SECRET` on donation-service and `secret` in the realm.

## Storage

The `DonationStore` interface has two implementations:
- `ElasticsearchDonationStore` (`medilink.store=elasticsearch`) uses Spring Data Elasticsearch `ElasticsearchOperations`. It writes to index `donations`, using criteria queries for lists and search and a terms aggregation for stats. The index and its mapping are created on first use, so the service starts before Elasticsearch is ready. Writes use `RefreshPolicy.WAIT_UNTIL`, so a donation counts for eligibility immediately.
- `InMemoryDonationStore` (`medilink.store=memory`) is used by dev and the tests.

Document fields: `id`, `donorId`, `siteId`, `requestId`, `appointmentId`, `bloodGroup` (keyword, stored as `O_NEG`), `quantity`, `donatedAt`, `stockUpdated`, `stockRetries`, `notes` and `createdAt`.

## Demo data
Demo data is loaded at start-up when the store is empty (`DEMO_DATA_ENABLED=false` to skip it). The loader retries for up to about 60 s while Elasticsearch starts. Seeds have `stockUpdated:true` and Stock is **not** called for them.
- Donor 6 (Youssef, O-) gave at site 2 twenty days ago, so he is **not eligible**. Matching therefore proposes O- donors 5, 7 and 15.
- Donor 9 (Karim, A-) gave at site 3 a hundred days ago, so he is eligible.

## Integration snippets

**docker-compose.yml**:
```yaml
  elasticsearch-donation:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.15.5
    environment:
      discovery.type: single-node
      xpack.security.enabled: "false"
      ES_JAVA_OPTS: -Xms512m -Xmx512m
    ports: ["9200:9200"]
    volumes: [elasticsearch-donation-data:/usr/share/elasticsearch/data]
    healthcheck:
      test: ["CMD-SHELL", "curl -fs http://localhost:9200/_cluster/health || exit 1"]
      interval: 10s
      retries: 30

  donation-service:
    build: ./donation-service
    ports: ["8085:8085"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      # defaults of the docker profile, shown for clarity:
      ELASTICSEARCH_URIS: http://elasticsearch-donation:9200
      SERVICE_AUTH_CLIENT_SECRET: donation-service-secret
      # STOCK_SERVICE_URL: http://stock-stub:8080   # only to bypass Eureka (e.g. WireMock stub)
    depends_on:
      elasticsearch-donation:
        condition: service_healthy
      eureka-server:
        condition: service_started
      keycloak:
        condition: service_started

volumes:
  elasticsearch-donation-data:
```

**api-gateway application.yml**:
```yaml
        - id: donation-service
          uri: lb://donation-service
          predicates:
            - Path=/api/donations/**
        - id: donation-service-docs
          uri: lb://donation-service
          predicates:
            - Path=/donation-service/v3/api-docs
          filters:
            - RewritePath=/donation-service/v3/api-docs, /v3/api-docs
```

**Appointment**: when `PATCH /api/appointments/{id}/complete` later records the donation, it should call `POST /api/donations` with `appointmentId`, `requestId`, `donorId`, `siteId` and `bloodGroup`.

**CI**: run `mvn -B verify` in `donation-service/`. Java 17 is enough, and no services are needed.
