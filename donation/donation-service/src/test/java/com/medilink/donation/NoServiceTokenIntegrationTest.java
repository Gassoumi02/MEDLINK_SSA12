package com.medilink.donation;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.medilink.donation.service.StockRetryJob;
import com.medilink.donation.store.DonationStore;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The retry job runs without a caller. Here the service account is configured but Keycloak is unreachable:
 * the call goes out without Authorization, Stock answers 401 (fallback), the donation stays pending and the
 * job does not break.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class NoServiceTokenIntegrationTest {

    private static final String STOCK_PATH = "/api/stocks/blood/donations";

    private static final int DEAD_PORT = StockDownIntegrationTest.freePort();

    static final WireMockServer stock = new WireMockServer(options().dynamicPort());

    static {
        stock.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("medilink.security.enabled", () -> "false");
        registry.add("medilink.clients.stock-service-url", stock::baseUrl);
        registry.add("medilink.service-auth.enabled", () -> "true");
        registry.add("medilink.service-auth.client-secret", () -> "test-secret");
        registry.add("medilink.service-auth.token-uri",
                () -> "http://localhost:" + DEAD_PORT + "/token");
    }

    @AfterAll
    static void stop() {
        stock.stop();
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    DonationStore store;

    @Autowired
    StockRetryJob retryJob;

    @Test
    void retryJobWithoutTokenDoesNotBreak() throws Exception {
        stock.stubFor(WireMock.post(STOCK_PATH).willReturn(aResponse().withStatus(401)));

        // No incoming Authorization header either (dev-like call).
        String body = mvc.perform(post("/api/donations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"donorId\":7,\"siteId\":2,\"bloodGroup\":\"O-\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stockUpdated").value(false))
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        assertThatCode(retryJob::run).doesNotThrowAnyException();

        assertThat(store.findById(id).orElseThrow().isStockUpdated()).isFalse();
        stock.verify(2, postRequestedFor(urlEqualTo(STOCK_PATH))
                .withHeader(HttpHeaders.AUTHORIZATION, absent()));

        // Stock accepts it once it is reachable with valid credentials (here: any call).
        stock.resetMappings();
        stock.stubFor(WireMock.post(STOCK_PATH).willReturn(okJson("{\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":3}")));
        retryJob.run();
        assertThat(store.findById(id).orElseThrow().isStockUpdated()).isTrue();
    }
}
