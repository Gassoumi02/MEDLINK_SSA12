# MediLink — Stock Service

Blood and medicine stocks of hospitals and pharmacies. Port **8084**, Neo4j (Spring Data Neo4j), Eureka name **`stock-service`**.
The demo shows blood; pharmacies use the same endpoints for medicines.

## Graph model

```
(:Site {siteId, siteName})-[:HOLDS]->(:StockItem {id, type: BLOOD|MEDICINE, bloodGroup?, medicineName?,
                                                 quantity, unit, surplus, expiresAt?, updatedAt})
(:StockMovement {id, donationId?, delta, reason, at})-[:ON]->(:StockItem)
```

- `siteId` is the User service id of the hospital or pharmacy. A Site is created when it first gets stock.
- A site has **one item per blood group** (BLOOD) or **per medicine name** (MEDICINE). Donations, surplus declarations and consumptions all update that item.
- Every change writes a `StockMovement` (`reason` = `DONATION`, `SURPLUS_DECLARED` or `CONSUMED`). This is the item's history.
- Unique constraints are created at start-up: `Site.siteId`, `StockItem.id`, `StockMovement.id` and **`StockMovement.donationId`**. The last one makes donations idempotent, even when two retries arrive at the same moment.
- `bloodGroup` is stored as the enum name (`O_NEG`) and written as `"O-"` in JSON.

## Run

| Profile | Command | Needs |
| --- | --- | --- |
| `dev` | `.\mvnw.cmd spring-boot:test-run "-Dspring-boot.run.profiles=dev"` | nothing: an **in-process Neo4j 5** (neo4j-harness), no Eureka, **no security** |
| default | `.\mvnw.cmd spring-boot:run` | Neo4j `bolt://localhost:7687` (neo4j/medilink123), Eureka `:8761`, Keycloak `:8180` |
| `docker` | set by the Dockerfile | compose hosts `neo4j-stock`, `eureka-server`, `keycloak` |

On Linux/macOS use `./mvnw`. Tests: `.\mvnw.cmd verify`. They use the same in-process Neo4j, so you don't need Docker.

**About dev.** `spring-boot:test-run` starts `src/test/java/.../TestStockServiceApplication`. It boots Neo4j 5.26 in-process on a free bolt port (no HTTP port, no auth, temp folder), then starts the real application against it. The harness is test-scoped, so it is never packaged in the jar. Data is lost when you stop it, and the demo data is reloaded at each start. `spring-boot:run` with the `dev` profile works too, but it needs a Neo4j on `localhost:7687` (for example Neo4j Desktop).

- Swagger UI: http://localhost:8084/swagger-ui.html
- Health: http://localhost:8084/actuator/health

### Neo4j connection (properties / env vars)

| Spring property | Env var | default | docker |
| --- | --- | --- | --- |
| `spring.neo4j.uri` | `NEO4J_URI` | `bolt://localhost:7687` | `bolt://neo4j-stock:7687` |
| `spring.neo4j.authentication.username` | `NEO4J_USERNAME` | `neo4j` | `neo4j` |
| `spring.neo4j.authentication.password` | `NEO4J_PASSWORD` | `medilink123` | `medilink123` |
| `spring.data.neo4j.database` | `NEO4J_DATABASE` | `neo4j` | `neo4j` |

Spring's relaxed names (`SPRING_NEO4J_URI`, ...) work as well. Other overrides: `EUREKA_URL`, `KEYCLOAK_ISSUER_URI`, `KEYCLOAK_JWK_SET_URI`, `SECURITY_ENABLED`, `DEMO_DATA_ENABLED`.

## API

| Method | Path | Who | Notes |
| --- | --- | --- | --- |
| GET | `/api/stocks/site/{siteId}` | authenticated | All items of a site. Always 200: an unknown site has `siteName: null` and `items: []` |
| POST | `/api/stocks/surplus` | hospital, pharmacy, admin | Declare a surplus. Creates or updates the site's item, sets `quantity` to the declared value and `surplus: true`. **201** |
| GET | `/api/stocks/surplus?type=BLOOD&bloodGroup=O-` | authenticated | Surplus items of all sites, used for redistribution. Both filters are optional. Encode `+` as `%2B` (a bare `O+`, which arrives as `O `, is understood too) |
| POST | `/api/stocks/blood/donations` | hospital, admin (Donation relays the caller's token) | **For Donation.** Adds `quantity` to the site's BLOOD item of that group, creating the Site and item if missing. **Idempotent on `donationId`**: **201** when counted, **200** with `duplicate: true` when already counted (stock unchanged) |
| PATCH | `/api/stocks/items/{itemId}/consume` | hospital, pharmacy, admin | `{quantity}`. Decrements atomically. **409** if not enough is left (nothing changes), 404 if the item is unknown |
| GET | `/api/stocks/items/{itemId}` | authenticated | One item, 404 if unknown |
| GET | `/api/stocks/items/{itemId}/movements` | authenticated | The item's history, newest first |

Errors use RFC 7807 `ProblemDetail` (`title` and `detail`). Validation errors also include `errors` per field. 401 means no or invalid token. 403 means the role is not allowed.

### Rules
- `type` is `BLOOD` or `MEDICINE`. BLOOD needs `bloodGroup` and MEDICINE needs `medicineName`, otherwise **400** with `errors.bloodGroup` / `errors.medicineName`. `quantity` must be ≥ 1.
- `unit` defaults to `units` (BLOOD) or `boxes` (MEDICINE). `expiresAt` is a date (`yyyy-MM-dd`).
- Blood groups are written `A+ A- B+ B- AB+ AB- O+ O-`. `O_NEG` is accepted too.
- Consume and donation updates are single Cypher statements that lock the node first, so concurrent calls can't lose an update or go below zero.

### JSON examples

`GET /api/stocks/site/2`
```json
{"siteId":2,"siteName":"Hôpital Charles Nicolle","items":[
  {"id":"demo-2-blood-o-neg","siteId":2,"siteName":"Hôpital Charles Nicolle","type":"BLOOD","bloodGroup":"O-",
   "medicineName":null,"quantity":2,"unit":"units","surplus":false,"expiresAt":null,"updatedAt":"2026-11-23T12:43:50.353Z"}]}
```

`POST /api/stocks/surplus`
```json
{"siteId":4,"siteName":"Pharmacie Centrale de Tunisie","type":"MEDICINE","medicineName":"Paracetamol 500mg","quantity":120,"unit":"boxes","expiresAt":"2027-12-31"}
```
→ 201, the item (same shape as above, `"surplus":true`).

`POST /api/stocks/blood/donations` (Donation service)
```json
{"donationId":"d-2026-0001","siteId":2,"bloodGroup":"O-","quantity":1}
```
→ 201 `{"siteId":2,"bloodGroup":"O-","quantity":3,"duplicate":false}`
→ same body again: 200 `{"siteId":2,"bloodGroup":"O-","quantity":3,"duplicate":true}`

A retry with the same `donationId` but a different body is still a duplicate. The response then shows the item the donation was first counted on. An optional `siteName` names a site that doesn't exist yet.

`PATCH /api/stocks/items/demo-2-blood-o-neg/consume` `{"quantity":99}` → 409
```json
{"type":"about:blank","title":"Insufficient stock","status":409,
 "detail":"Not enough stock on item demo-2-blood-o-neg: 3 available, 99 requested",
 "instance":"/api/stocks/items/demo-2-blood-o-neg/consume","itemId":"demo-2-blood-o-neg","available":3,"requested":99}
```

## Contract for Donation (OpenFeign)

```java
@FeignClient(name = "stock-service", url = "${medilink.clients.stock-url:}", fallbackFactory = StockClientFallbackFactory.class)
public interface StockClient {
    @PostMapping("/api/stocks/blood/donations")
    StockUpdate addDonation(@RequestBody StockDonation body);   // {donationId, siteId, bloodGroup, quantity}
}
// StockUpdate = {siteId, bloodGroup, quantity, duplicate}. Treat any 2xx (201 or 200) as success:
// set stockUpdated=true. It is safe to retry as often as needed with the same donationId.
```

## Demo data
Loaded at start-up when there is no Site yet (`DEMO_DATA_ENABLED=false` skips it). Sites use the User service ids and names:

| Site | Item id | Item |
| --- | --- | --- |
| 2 Hôpital Charles Nicolle | `demo-2-blood-o-neg` | BLOOD O- **2** units (the urgent shortage) |
| 2 | `demo-2-blood-a-pos` | BLOOD A+ 8 units |
| 2 | `demo-2-blood-b-pos` | BLOOD B+ 5 units |
| 3 Hôpital Abderrahmen Mami | `demo-3-blood-o-pos` | BLOOD O+ 6 units |
| 4 Pharmacie Centrale de Tunisie | `demo-4-medicine-paracetamol` | MEDICINE Paracetamol 500mg 120 boxes, **surplus** |

## Tests
`.\mvnw.cmd verify`: 48 tests. The repository, service, API and context tests run against a real in-process Neo4j (`org.neo4j.test:neo4j-harness` 5.26, Java 17, Windows OK). They cover:
- idempotency: the same `donationId` twice is counted once, and so are 6 concurrent retries
- validation 400s
- consume beyond the quantity → 409, and nothing changes
- surplus create, update and filters
- demo data and constraints

`@WebMvcTest` checks the 401 / 403 rules for each role, the JSON shapes and the Keycloak role mapping.

## Integration snippets

**docker-compose.yml** (Omar):
```yaml
  neo4j-stock:
    image: neo4j:5.26-community
    environment:
      NEO4J_AUTH: neo4j/medilink123
    ports: ["7474:7474", "7687:7687"]       # browser http://localhost:7474
    volumes: [neo4j-stock-data:/data]
    healthcheck:
      test: ["CMD-SHELL", "cypher-shell -u neo4j -p medilink123 'RETURN 1' || exit 1"]
      interval: 10s
      retries: 10

  stock-service:
    build: ./stock-service
    ports: ["8084:8084"]
    environment:
      SPRING_PROFILES_ACTIVE: docker
      NEO4J_URI: bolt://neo4j-stock:7687
      NEO4J_USERNAME: neo4j
      NEO4J_PASSWORD: medilink123
    depends_on:
      neo4j-stock: {condition: service_healthy}
      eureka-server: {condition: service_started}
      keycloak: {condition: service_started}
```
(add `neo4j-stock-data:` under `volumes:`)

**api-gateway application.yml** (Omar):
```yaml
        - id: stock-service
          uri: lb://stock-service
          predicates:
            - Path=/api/stocks/**
        - id: stock-service-docs
          uri: lb://stock-service
          predicates:
            - Path=/stock-service/v3/api-docs
          filters:
            - RewritePath=/stock-service/v3/api-docs, /v3/api-docs
```

**CI** (Aziz): run `mvn -B verify` in `stock-service/`. Java 17 is enough, and no services or Docker are needed.
