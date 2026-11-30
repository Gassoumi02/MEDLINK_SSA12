# MediLink

**The right donation, in the right place, at the right time.**

MediLink is a microservices platform that connects **hospitals**, **pharmacies** and **donors**. When a hospital publishes an urgent blood need, MediLink finds the nearest compatible and eligible donors, alerts them in the app, lets them book a slot, records the donation and updates the stock automatically.

![CI](https://github.com/Gassoumi02/MEDLINK_SSA12/actions/workflows/ci.yml/badge.svg)

---

## Table of contents

- [Architecture](#architecture)
- [Microservices](#microservices)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Useful URLs](#useful-urls)
- [API documentation (Swagger)](#api-documentation-swagger)
- [Demo scenario](#demo-scenario)
- [Project structure](#project-structure)
- [Team](#team)
- [Git workflow](#git-workflow)

---

## Architecture

The frontend talks **only** to the API Gateway (port 8080). The Gateway checks the user's token with Keycloak, finds the services in Eureka and routes each call. Each microservice owns its own database, and services call each other with OpenFeign, protected by Resilience4j.

```mermaid
flowchart TB
    FE["Frontend (React)<br/>hospitals · pharmacies · donors"] --> GW["API Gateway :8080"]
    GW -. token check .-> KC["Keycloak<br/>login and roles"]
    GW -. service lookup .-> EU["Eureka Server :8761"]

    GW --> US["User :8081<br/>PostgreSQL"]
    GW --> RQ["Request :8082<br/>MongoDB"]
    GW --> AP["Appointment :8083<br/>MySQL"]
    GW --> ST["Stock :8084<br/>Neo4j"]
    GW --> DO["Donation :8085<br/>Elasticsearch"]
    GW --> MA["Matching :8086<br/>Redis"]

    RQ -- "checks site (OpenFeign)" --> US
    MA -- "blood group + position" --> RQ
    MA -- "eligible donors" --> DO
    AP -- "books a slot" --> MA
    DO -- "updates stock" --> ST
```

### Service-to-service calls

| Caller | Called | Why | Fallback (Resilience4j) |
| --- | --- | --- | --- |
| Request | User | Check that the requesting hospital or pharmacy exists | Request saved as "to verify" |
| Matching | Request | Get the blood group and the hospital's position | Matching postponed, error message to the hospital |
| Matching | Donation | Keep only donors who are eligible to give | No donor proposed until Donation is back |
| Appointment | Matching | Book a slot only for a notified donor | Booking refused with a clear message |
| Donation | Stock | Update the stock after each donation | Donation saved, stock update retried later |

---

## Microservices

| Service | Name in Eureka | Port | Database | Main endpoints | Owner |
| --- | --- | --- | --- | --- | --- |
| API Gateway | `api-gateway` | 8080 | — | Routes every `/api/**` call | Omar Ben Dhieb |
| Eureka Server | `eureka-server` | 8761 | — | Service registry dashboard | Hamza Gassoumi |
| User | `user-service` | 8081 | PostgreSQL | `POST /api/users` · `GET /api/users/{id}` | Aziz Zarouk |
| Request | `request-service` | 8082 | MongoDB | `POST /api/requests` · `GET /api/requests/urgent` | Hamza Gassoumi |
| Appointment | `appointment-service` | 8083 | MySQL | `POST /api/appointments` · `GET /api/appointments/donor/{id}` | Aziz Zarouk |
| Stock | `stock-service` | 8084 | Neo4j | `POST /api/stocks/surplus` · `GET /api/stocks/site/{id}` | Omar Ben Dhieb |
| Donation | `donation-service` | 8085 | Elasticsearch | `POST /api/donations` · `GET /api/donations/donor/{id}/eligibility` | Omar Ben Dhieb |
| Matching | `matching-service` | 8086 | Redis | `POST /api/matching/{requestId}` · `GET /api/matching/{requestId}/donors` · `GET /api/matching/donor/{id}/alerts` | Hamza Gassoumi |

### Business rules

- **Blood compatibility:** Matching applies the full ABO and Rh rules (for example, O− can give to every group, AB+ can receive from every group).
- **Distance:** User stores each donor's latitude and longitude; Matching ranks donors from nearest to farthest with the Haversine formula.
- **Eligibility:** Donation enforces the minimum delay between two donations.
- **Alerts:** donors are notified with in-app alerts, shown on their page.
- **Stock:** stores both blood and medicines. The demo shows blood.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Language | Java 17 |
| Framework | Spring Boot 3.x, Spring Cloud (Gateway, Eureka, OpenFeign) |
| Resilience | Resilience4j (circuit breaker + fallback) |
| Security | Keycloak (roles: `donor`, `hospital`, `pharmacy`, `admin`) |
| API docs | springdoc-openapi (Swagger UI) |
| Databases | PostgreSQL, MongoDB, MySQL, Neo4j, Elasticsearch, Redis |
| Frontend | React + `keycloak-js` |
| Containers | Docker, Docker Compose |
| CI | GitHub Actions (`mvn verify` on every push) |

---

## Getting started

### Prerequisites

- Java 17
- Maven 3.9+ (or the `mvnw` wrapper in each service)
- Docker and Docker Compose
- Node.js 18+ (for the frontend)

### Option 1: run everything with Docker Compose (recommended)

```bash
git clone https://github.com/Gassoumi02/MEDLINK_SSA12.git
cd MEDLINK_SSA12
docker compose up --build
```

This starts Eureka, Keycloak, the Gateway, the 6 microservices and their 6 databases. Each service loads its demo data at start-up.

### Option 2: run the services locally

Start the databases first (`docker compose up` for the database containers only), then each project in its own terminal, **in this order**:

```bash
# 1. Service registry
cd Backend/eureka-server && ./mvnw spring-boot:run

# 2. The microservices (one terminal each)
cd Backend/user-service && ./mvnw spring-boot:run
cd Backend/request-service && ./mvnw spring-boot:run
cd Backend/appointment-service && ./mvnw spring-boot:run
cd Backend/stock-service && ./mvnw spring-boot:run
cd Backend/donation-service && ./mvnw spring-boot:run
cd Backend/matching-service && ./mvnw spring-boot:run

# 3. Gateway, last
cd Backend/api-gateway && ./mvnw spring-boot:run

# 4. Frontend
cd Frontend && npm install && npm run dev
```

On Windows, use `.\mvnw.cmd spring-boot:run`.

### Run the tests

```bash
cd Backend/<service-folder>
./mvnw verify
```

---

## Useful URLs

| What | URL |
| --- | --- |
| Eureka dashboard | http://localhost:8761 |
| API Gateway | http://localhost:8080 |
| **Swagger UI, all services (through the Gateway)** | **http://localhost:8080/swagger-ui.html** |
| Swagger UI, User | http://localhost:8081/swagger-ui.html |
| Swagger UI, Request | http://localhost:8082/swagger-ui.html |
| Swagger UI, Appointment | http://localhost:8083/swagger-ui.html |
| Swagger UI, Stock | http://localhost:8084/swagger-ui.html |
| Swagger UI, Donation | http://localhost:8085/swagger-ui.html |
| Swagger UI, Matching | http://localhost:8086/swagger-ui.html |
| Keycloak admin console | http://localhost:8180 |

Keycloak runs on port 8180 so that it does not clash with the Gateway on 8080. The test users (one per role) are defined in `keycloak/medilink-realm.json`.

### Example call through the Gateway

```bash
# Get a token from Keycloak, then:
curl -H "Authorization: Bearer <token>" http://localhost:8080/api/requests/urgent
```

A call without a valid token is refused by the Gateway.

---

## API documentation (Swagger)

Every service documents its API with OpenAPI 3 (springdoc), and the Gateway gathers all of them in **one Swagger UI**:

**http://localhost:8080/swagger-ui.html**

- Pick a service in the menu at the top right (User, Request, Appointment, Stock, Donation, Matching).
- Click **Authorize** and paste a Keycloak access token, then use **Try it out** on any endpoint.
- Requests sent from Swagger go through the Gateway, exactly like the frontend's.
- Each service also keeps its own Swagger UI on its port (see [Useful URLs](#useful-urls)).

<details>
<summary><b>How it is set up</b></summary>

**1. In each microservice** (`pom.xml`):

```xml
<dependency>
  <groupId>org.springdoc</groupId>
  <artifactId>springdoc-openapi-starter-webmvc-ui</artifactId>
  <version>2.8.9</version>
</dependency>
```

**2. In each microservice**, an OpenAPI config (title, Gateway server, token button):

```java
@Configuration
@OpenAPIDefinition(
    info = @Info(title = "MediLink - Stock Service", version = "1.0",
                 description = "Blood and medicine stocks"),
    servers = @Server(url = "http://localhost:8080"),
    security = @SecurityRequirement(name = "bearerAuth"))
@SecurityScheme(name = "bearerAuth", type = SecuritySchemeType.HTTP,
                scheme = "bearer", bearerFormat = "JWT")
public class OpenApiConfig { }
```

Controllers are documented with `@Tag` and `@Operation`:

```java
@Tag(name = "Stock", description = "Blood and medicine stocks")
@RestController
@RequestMapping("/api/stocks")
public class StockController {

    @Operation(summary = "Declare a stock surplus")
    @PostMapping("/surplus")
    public ResponseEntity<Stock> declareSurplus(@RequestBody Stock stock) { ... }
}
```

**3. In the Gateway** (`pom.xml`), the WebFlux version of springdoc:

```xml
<dependency>
  <groupId>org.springdoc</groupId>
  <artifactId>springdoc-openapi-starter-webflux-ui</artifactId>
  <version>2.8.9</version>
</dependency>
```

**4. In the Gateway** (`application.yml`), one docs route per service and the list shown in the menu:

```yaml
spring:
  cloud:
    gateway:
      routes:
        # ... the /api/** routes of each service ...
        - id: stock-service-docs
          uri: lb://stock-service
          predicates:
            - Path=/stock-service/v3/api-docs
          filters:
            - RewritePath=/stock-service/v3/api-docs, /v3/api-docs
        # same docs route for user, request, appointment, donation, matching

springdoc:
  swagger-ui:
    urls:
      - name: User
        url: /user-service/v3/api-docs
      - name: Request
        url: /request-service/v3/api-docs
      - name: Appointment
        url: /appointment-service/v3/api-docs
      - name: Stock
        url: /stock-service/v3/api-docs
      - name: Donation
        url: /donation-service/v3/api-docs
      - name: Matching
        url: /matching-service/v3/api-docs
```

**5. In the Gateway security config**, the Swagger pages stay open without a token: `/swagger-ui.html`, `/swagger-ui/**`, `/webjars/**`, `/v3/api-docs/**` and `/*/v3/api-docs`. The `/api/**` routes still require a valid token.

</details>

---

## Demo scenario

1. **Need:** a hospital logs in and publishes an urgent need for O− blood (**Request**).
2. **Alert:** **Matching** finds compatible, eligible donors nearest first and sends them an in-app alert.
3. **Appointment:** a donor opens the alert and books a slot (**Appointment**).
4. **Donation:** the donation is recorded and the donor's eligibility is updated (**Donation**).
5. **Stock:** the stock and the hospital dashboard update automatically (**Stock**).

**Resilience check:** stop the Stock service during the demo. Donation still answers with a clear fallback, and nothing else crashes.

---

## Project structure

```
MEDLINK_SSA12/
├── Backend/
│   ├── api-gateway/            # Spring Cloud Gateway
│   ├── eureka-server/          # Service registry
│   ├── user-service/           # Users, roles, blood group, location, sign-up by role
│   ├── request-service/        # Urgent needs published by hospitals
│   ├── appointment-service/    # Donation slots
│   ├── stock-service/          # Blood and medicine stocks
│   ├── donation-service/       # Donations and eligibility
│   ├── matching-service/       # Compatible nearby donors + in-app alerts
│   └── keycloak/               # Realm export (roles, test users) and login theme
├── Frontend/                   # React app
├── Documentation/
│   ├── Presentation/           # Session 4 deck (.pptx)
│   ├── Diagrams/               # Global architecture, journey of a donation, sign-up flow
│   ├── screenshots/            # Every screen, light and dark
│   └── MediLink-Rendu-Seance4.pdf
├── scripts/                    # up, demo, regression, role-flow
├── .github/workflows/ci.yml
├── docker-compose.yml
└── README.md
```

Each folder under `Backend/` is an **independent Spring Boot project**, with its own `pom.xml`, `Dockerfile`, database and tests, and no shared code.

### Documentation (session 4)

- Report (French): [Documentation/MediLink-Rendu-Seance4.pdf](Documentation/MediLink-Rendu-Seance4.pdf)
- Presentation: [Documentation/Presentation/MediLink-Presentation.pptx](Documentation/Presentation/MediLink-Presentation.pptx)
- Global architecture diagram: [Documentation/Diagrams/architecture-globale.svg](Documentation/Diagrams/architecture-globale.svg)
- Other diagrams: [journey of a donation](Documentation/Diagrams/parcours-d-un-don.svg), [sign-up and verification](Documentation/Diagrams/inscription-et-validation.svg)

---

## Team

| Member | Microservices | Shared part |
| --- | --- | --- |
| **Omar Ben Dhieb** | Stock, Donation | API Gateway, Docker Compose |
| **Hamza Gassoumi** | Request, Matching | Eureka Server, Keycloak |
| **Aziz Zarouk** | Appointment, User | Frontend shell, CI, README |

---

## Git workflow

- `main`: the version presented.
- `develop`: where finished work is merged.
- One branch per service: `feature/stock-service`, `feature/api-gateway`, and so on.
- Commit messages: `feat(stock): add surplus endpoint`, `fix(gateway): route for matching`.
- CI must be green before merging into `develop`.
