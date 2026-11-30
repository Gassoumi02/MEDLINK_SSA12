package com.medilink.gateway;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.io.IOException;
import java.net.ServerSocket;
import java.util.List;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.okJson;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;

/**
 * Gateway with its real lb:// routes. Service discovery = Spring Cloud's simple discovery client:
 * user, request, appointment and stock point to one WireMock server, matching points to a closed
 * port (connection refused) and donation is not registered at all.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestJwtConfig.class)
class ApiGatewayIntegrationTest {

    static final WireMockServer downstream = new WireMockServer(options().dynamicPort());
    static final int closedPort = freePort();

    static {
        downstream.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("eureka.client.enabled", () -> "false");
        registry.add("medilink.security.enabled", () -> "true");
        for (String service : List.of("user-service", "request-service", "appointment-service", "stock-service")) {
            registry.add("spring.cloud.discovery.client.simple.instances." + service + "[0].uri", downstream::baseUrl);
        }
        registry.add("spring.cloud.discovery.client.simple.instances.matching-service[0].uri",
                () -> "http://localhost:" + closedPort);
    }

    @AfterAll
    static void stopWireMock() {
        downstream.stop();
    }

    @Autowired
    WebTestClient client;

    @BeforeEach
    void reset() {
        downstream.resetAll();
    }

    // ---------- routing ----------

    @ParameterizedTest
    @ValueSource(strings = {"/api/users/me", "/api/requests/urgent", "/api/appointments/donor/5",
            "/api/stocks/site/2"})
    void routeForwardsPathAndAuthorizationHeaderUntouched(String path) {
        downstream.stubFor(get(urlPathEqualTo(path)).willReturn(okJson("{\"ok\":true}")));

        client.get().uri(path + "?page=1")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.ok").isEqualTo(true);

        downstream.verify(getRequestedFor(urlEqualTo(path + "?page=1"))
                .withHeader(HttpHeaders.AUTHORIZATION, equalTo("Bearer " + TestJwtConfig.HOSPITAL)));
    }

    @Test
    void downstreamStatusAndBodyArePassedThrough() {
        downstream.stubFor(get(urlEqualTo("/api/requests/unknown")).willReturn(aResponse().withStatus(404)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"title\":\"Not Found\",\"detail\":\"Request unknown not found\"}")));

        client.get().uri("/api/requests/unknown")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.detail").isEqualTo("Request unknown not found");
    }

    // ---------- security ----------

    @Test
    void apiWithoutTokenIs401AndNeverReachesTheService() {
        client.get().uri("/api/requests/urgent")
                .exchange()
                .expectStatus().isUnauthorized();

        downstream.verify(0, getRequestedFor(urlPathEqualTo("/api/requests/urgent")));
    }

    // ---------- public welcome-page data ----------

    @Test
    void publicNeedsSummaryWithoutTokenIsForwardedToRequestService() {
        downstream.stubFor(get(urlEqualTo("/api/public/needs/summary"))
                .willReturn(okJson("{\"openNeeds\":1,\"hospitals\":[{\"siteName\":\"Hôpital Charles Nicolle\"}]}")
                        .withHeader(HttpHeaders.CACHE_CONTROL, "max-age=10, public")));

        client.get().uri("/api/public/needs/summary")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.CACHE_CONTROL, "max-age=10, public")
                .expectBody()
                .jsonPath("$.openNeeds").isEqualTo(1)
                .jsonPath("$.hospitals[0].siteName").isEqualTo("Hôpital Charles Nicolle");

        downstream.verify(1, getRequestedFor(urlEqualTo("/api/public/needs/summary"))
                .withoutHeader(HttpHeaders.AUTHORIZATION));
    }

    @Test
    void publicNeedsSummaryCorsPreflightAndSimpleGetFromFrontend() {
        client.options().uri("/api/public/needs/summary")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173")
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_MAX_AGE, "3600");
        downstream.verify(0, WireMock.anyRequestedFor(WireMock.anyUrl()));

        downstream.stubFor(get(urlEqualTo("/api/public/needs/summary")).willReturn(okJson("{\"openNeeds\":0}")));
        client.get().uri("/api/public/needs/summary")
                .header(HttpHeaders.ORIGIN, "http://localhost:3000")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:3000");
    }

    @Test
    void publicNeedsSummaryPreflightFromUnknownOriginIsRejected() {
        client.options().uri("/api/public/needs/summary")
                .header(HttpHeaders.ORIGIN, "http://evil.example")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .exchange()
                .expectStatus().isForbidden();
    }

    @Test
    void publicPathIsReadOnlyAndRequestsStillNeedAToken() {
        client.post().uri("/api/public/needs/summary").exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/requests/urgent").exchange().expectStatus().isUnauthorized();
        client.get().uri("/api/requests/demo-o-neg-charles-nicolle").exchange().expectStatus().isUnauthorized();

        downstream.verify(0, WireMock.anyRequestedFor(WireMock.anyUrl()));
    }

    @Test
    void apiWithInvalidTokenIs401() {
        client.get().uri("/api/users/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer not-a-valid-jwt")
                .exchange()
                .expectStatus().isUnauthorized();
    }

    @Test
    void platformHealthWithoutTokenIs401() {
        client.get().uri("/api/platform/health").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void platformHealthForNonAdminIs403() {
        client.get().uri("/api/platform/health")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isForbidden();
    }

    @Test
    void actuatorHealthIsPublic() {
        client.get().uri("/actuator/health").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("UP");
    }

    // ---------- platform health ----------

    @Test
    void platformHealthListsTheSixServicesForAdmin() {
        downstream.stubFor(get(urlEqualTo("/actuator/health")).willReturn(okJson("{\"status\":\"UP\"}")));

        client.get().uri("/api/platform/health")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.ADMIN)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.length()").isEqualTo(6)
                .jsonPath("$[0].service").isEqualTo("user-service")
                .jsonPath("$[0].status").isEqualTo("UP")
                .jsonPath("$[0].instances").isEqualTo(1)
                .jsonPath("$[1].service").isEqualTo("request-service")
                .jsonPath("$[1].status").isEqualTo("UP")
                .jsonPath("$[2].service").isEqualTo("appointment-service")
                .jsonPath("$[2].status").isEqualTo("UP")
                .jsonPath("$[3].service").isEqualTo("stock-service")
                .jsonPath("$[3].status").isEqualTo("UP")
                .jsonPath("$[4].service").isEqualTo("donation-service")   // not registered
                .jsonPath("$[4].status").isEqualTo("DOWN")
                .jsonPath("$[4].instances").isEqualTo(0)
                .jsonPath("$[5].service").isEqualTo("matching-service")   // registered, connection refused
                .jsonPath("$[5].status").isEqualTo("DOWN")
                .jsonPath("$[5].instances").isEqualTo(0);
    }

    @Test
    void platformHealthReportsDownWhenServiceAnswersDown() {
        downstream.stubFor(get(urlEqualTo("/actuator/health"))
                .willReturn(aResponse().withStatus(503).withHeader("Content-Type", "application/json")
                        .withBody("{\"status\":\"DOWN\"}")));

        client.get().uri("/api/platform/health")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.ADMIN)
                .exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$[0].status").isEqualTo("DOWN")
                .jsonPath("$[0].instances").isEqualTo(0);
    }

    // ---------- CORS ----------

    @Test
    void corsPreflightFromFrontendIs200WithSingleHeaderValues() {
        client.options().uri("/api/requests/urgent")
                .header(HttpHeaders.ORIGIN, "http://localhost:3000")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:3000")
                .expectHeader().value(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, containsString("PATCH"))
                .expectHeader().value(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, containsString("authorization"))
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_MAX_AGE, "3600")
                .expectHeader().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS);

        downstream.verify(0, WireMock.anyRequestedFor(WireMock.anyUrl()));
    }

    @Test
    void corsPreflightOnGatewayOwnEndpointIs200() {
        client.options().uri("/api/platform/health")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173");
    }

    @Test
    void corsPreflightFromUnknownOriginIsRejected() {
        client.options().uri("/api/requests/urgent")
                .header(HttpHeaders.ORIGIN, "http://evil.example")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                .exchange()
                .expectStatus().isForbidden()
                .expectHeader().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN);
    }

    @Test
    void corsHeadersAddedByAServiceAreDeduplicated() {
        downstream.stubFor(get(urlEqualTo("/api/stocks/site/2")).willReturn(okJson("{\"siteId\":2}")
                .withHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:3000")
                .withHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true")));

        var result = client.get().uri("/api/stocks/site/2")
                .header(HttpHeaders.ORIGIN, "http://localhost:3000")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isOk()
                .returnResult(String.class);

        HttpHeaders headers = result.getResponseHeaders();
        assertThat(headers.get(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN)).containsExactly("http://localhost:3000");
        List<String> credentials = headers.get(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS);
        assertThat(credentials == null ? List.of() : credentials).hasSizeLessThanOrEqualTo(1);
    }

    // ---------- docs / swagger ----------

    @Test
    void docsRouteRewritesToServiceApiDocsWithoutToken() {
        downstream.stubFor(get(urlEqualTo("/v3/api-docs"))
                .willReturn(okJson("{\"openapi\":\"3.0.1\",\"info\":{\"title\":\"MediLink - User Service\"}}")));

        client.get().uri("/user-service/v3/api-docs")
                .exchange()
                .expectStatus().isOk()
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_JSON)
                .expectBody().jsonPath("$.info.title").isEqualTo("MediLink - User Service");

        downstream.verify(1, getRequestedFor(urlEqualTo("/v3/api-docs")));
        downstream.verify(0, getRequestedFor(urlEqualTo("/user-service/v3/api-docs")));
    }

    @Test
    void swaggerUiIsPublic() {
        client.get().uri("/swagger-ui.html").exchange()
                .expectStatus().value(s -> assertThat(HttpStatus.valueOf(s).is2xxSuccessful()
                        || HttpStatus.valueOf(s).is3xxRedirection()).isTrue());
        client.get().uri("/webjars/swagger-ui/index.html").exchange().expectStatus().isOk();
    }

    @Test
    void swaggerConfigListsTheSixServices() {
        client.get().uri("/v3/api-docs/swagger-config").exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.urls.length()").isEqualTo(6)
                .jsonPath("$.urls[?(@.name=='User')].url").isEqualTo("/user-service/v3/api-docs")
                .jsonPath("$.urls[?(@.name=='Request')].url").isEqualTo("/request-service/v3/api-docs")
                .jsonPath("$.urls[?(@.name=='Appointment')].url").isEqualTo("/appointment-service/v3/api-docs")
                .jsonPath("$.urls[?(@.name=='Stock')].url").isEqualTo("/stock-service/v3/api-docs")
                .jsonPath("$.urls[?(@.name=='Donation')].url").isEqualTo("/donation-service/v3/api-docs")
                .jsonPath("$.urls[?(@.name=='Matching')].url").isEqualTo("/matching-service/v3/api-docs");
    }

    // ---------- fallback 503 ----------

    @Test
    void serviceNotRegisteredGives503ProblemDetail() {
        client.get().uri("/api/donations/donor/5/eligibility")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isEqualTo(HttpStatus.SERVICE_UNAVAILABLE)
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.status").isEqualTo(503)
                .jsonPath("$.title").isEqualTo("Service unavailable")
                .jsonPath("$.detail").isEqualTo("donation-service is unavailable, please try again later")
                .jsonPath("$.trace").doesNotExist();
    }

    @Test
    void serviceRefusingConnectionGives503ProblemDetail() {
        client.get().uri("/api/matching/donor/5/alerts")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + TestJwtConfig.HOSPITAL)
                .exchange()
                .expectStatus().isEqualTo(HttpStatus.SERVICE_UNAVAILABLE)
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.title").isEqualTo("Service unavailable")
                .jsonPath("$.detail").isEqualTo("matching-service is unavailable, please try again later");
    }

    @Test
    void docsRouteOfMissingServiceGives503ProblemDetail() {
        client.get().uri("/donation-service/v3/api-docs")
                .exchange()
                .expectStatus().isEqualTo(HttpStatus.SERVICE_UNAVAILABLE)
                .expectBody()
                .jsonPath("$.detail").isEqualTo("donation-service is unavailable, please try again later");
    }

    private static int freePort() {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
