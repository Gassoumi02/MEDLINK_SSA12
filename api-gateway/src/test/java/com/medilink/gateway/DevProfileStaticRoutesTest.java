package com.medilink.gateway;

import com.github.tomakehurst.wiremock.WireMockServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.okJson;
import static com.github.tomakehurst.wiremock.client.WireMock.urlEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;

/**
 * dev profile: static http:// routes (here: user-service → WireMock), no Eureka, security off.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("dev")
class DevProfileStaticRoutesTest {

    static final WireMockServer userService = new WireMockServer(options().dynamicPort());

    static final int closedPort = freePort();

    static {
        userService.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("medilink.services.user-service", userService::baseUrl);
        // keep the test hermetic: the other services point to a port where nothing listens
        for (String s : new String[]{"request-service", "appointment-service", "stock-service",
                "donation-service", "matching-service"}) {
            registry.add("medilink.services." + s, () -> "http://localhost:" + closedPort);
        }
        registry.add("medilink.health.timeout", () -> "1s");
    }

    @AfterAll
    static void stop() {
        userService.stop();
    }

    @Autowired
    WebTestClient client;

    @Test
    void staticRouteWorksWithoutTokenWhenSecurityIsOff() {
        userService.stubFor(get(urlEqualTo("/api/users/2")).willReturn(okJson("{\"id\":2}")));

        client.get().uri("/api/users/2").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.id").isEqualTo(2);

        userService.verify(getRequestedFor(urlEqualTo("/api/users/2")));
    }

    @Test
    void platformHealthCallsStaticTargets() {
        userService.stubFor(get(urlEqualTo("/actuator/health")).willReturn(okJson("{\"status\":\"UP\"}")));

        client.get().uri("/api/platform/health").exchange()
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.length()").isEqualTo(6)
                .jsonPath("$[0].service").isEqualTo("user-service")
                .jsonPath("$[0].status").isEqualTo("UP")
                .jsonPath("$[0].instances").isEqualTo(1)
                .jsonPath("$[1].service").isEqualTo("request-service")
                .jsonPath("$[1].status").isEqualTo("DOWN")
                .jsonPath("$[1].instances").isEqualTo(0);
    }

    @Test
    void staticTargetDownGives503ProblemDetail() {
        client.get().uri("/api/stocks/site/2").exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.title").isEqualTo("Service unavailable")
                .jsonPath("$.detail").isEqualTo("stock-service is unavailable, please try again later");
    }

    private static int freePort() {
        try (java.net.ServerSocket socket = new java.net.ServerSocket(0)) {
            return socket.getLocalPort();
        } catch (java.io.IOException e) {
            throw new IllegalStateException(e);
        }
    }
}
