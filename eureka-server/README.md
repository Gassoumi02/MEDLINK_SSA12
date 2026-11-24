# Eureka Server

Service registry of MediLink. Port **8761**, Spring Boot 3.4.5, Spring Cloud 2024.0.1.
Every microservice and the API Gateway register here; the Gateway (`lb://...`) and the OpenFeign clients look services up here.

| Setting | Value |
|---|---|
| Dashboard | http://localhost:8761 |
| Registry (REST) | http://localhost:8761/eureka/apps (add `Accept: application/json` for JSON) |
| Health | http://localhost:8761/actuator/health |
| Self-preservation | **off** (`EUREKA_SELF_PRESERVATION=false`), eviction every 5 s, so a stopped service leaves the registry quickly |
| Registers with itself | no (standalone registry) |

Environment overrides: `SERVER_PORT` (default 8761), `EUREKA_HOSTNAME` (default `localhost`), `EUREKA_SELF_PRESERVATION`.

Clients use `eureka.client.service-url.defaultZone`: `http://localhost:8761/eureka/` locally, `http://eureka-server:8761/eureka/` in Docker
(every service reads it from `EUREKA_URL`).

## Run

```bash
./mvnw spring-boot:run          # Windows: .\mvnw.cmd spring-boot:run
```

## Test

```bash
./mvnw -B verify                # Windows: .\mvnw.cmd -B verify
```

The tests start the server on a random port and check that the context loads with self-preservation off, that the
dashboard `GET /` and `GET /eureka/apps` answer 200, and that `/actuator/health` is `UP`. No Docker needed.

## Docker

```bash
docker build -t medilink/eureka-server .
docker run -p 8761:8761 medilink/eureka-server
```

In the platform `docker-compose.yml` it is the service `eureka-server`; the others wait for it to be healthy.
