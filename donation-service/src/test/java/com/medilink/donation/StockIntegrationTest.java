package com.medilink.donation;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.medilink.donation.model.Donation;
import com.medilink.donation.service.StockRetryJob;
import com.medilink.donation.store.DonationStore;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full context with WireMock standing in for stock-service and for the Keycloak token endpoint.
 * Proves the Feign client, the token relay, the Resilience4j fallback and the retry job.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StockIntegrationTest {

    private static final String STOCK_PATH = "/api/stocks/blood/donations";
    private static final String TOKEN_PATH = "/realms/medilink/protocol/openid-connect/token";

    static final WireMockServer wireMock = new WireMockServer(options().dynamicPort());

    static {
        wireMock.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("medilink.security.enabled", () -> "false");
        registry.add("medilink.clients.stock-service-url", wireMock::baseUrl);
        registry.add("medilink.service-auth.enabled", () -> "true");
        registry.add("medilink.service-auth.token-uri", () -> wireMock.baseUrl() + TOKEN_PATH);
        registry.add("medilink.service-auth.client-id", () -> "donation-service");
        registry.add("medilink.service-auth.client-secret", () -> "test-secret");
    }

    @AfterAll
    static void stop() {
        wireMock.stop();
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    DonationStore store;

    @Autowired
    StockRetryJob retryJob;

    @Autowired
    ObjectMapper json;

    @BeforeEach
    void reset() {
        wireMock.resetAll();
        wireMock.stubFor(WireMock.post(TOKEN_PATH).willReturn(okJson(
                "{\"access_token\":\"service-token\",\"expires_in\":300,\"token_type\":\"Bearer\"}")));
    }

    private static void stockAnswers(int status) {
        wireMock.stubFor(WireMock.post(STOCK_PATH).willReturn(status == 200
                ? okJson("{\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":6,\"duplicate\":false}")
                : aResponse().withStatus(status)));
    }

    private JsonNode recordDonation(long donorId) throws Exception {
        String body = mvc.perform(post("/api/donations")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"donorId\":" + donorId + ",\"siteId\":2,\"bloodGroup\":\"O-\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body);
    }

    @Test
    void stockUpIsCalledWithTheCallersTokenAndStockUpdatedIsTrue() throws Exception {
        stockAnswers(200);
        JsonNode donation = recordDonation(101);

        assertThat(donation.get("stockUpdated").asBoolean()).isTrue();
        String id = donation.get("id").asText();
        wireMock.verify(1, postRequestedFor(urlEqualTo(STOCK_PATH))
                .withHeader(HttpHeaders.AUTHORIZATION, equalTo("Bearer user-token"))
                .withRequestBody(equalToJson(
                        "{\"donationId\":\"" + id + "\",\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":1}")));
        wireMock.verify(0, postRequestedFor(urlEqualTo(TOKEN_PATH)));
        assertThat(store.findById(id).orElseThrow().isStockUpdated()).isTrue();

        mvc.perform(get("/api/donations/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.stockUpdated").value(true));
    }

    @Test
    void stock500SavesTheDonationThenTheRetryJobSucceedsWithTheServiceToken() throws Exception {
        stockAnswers(500);
        JsonNode donation = recordDonation(102);
        String id = donation.get("id").asText();

        assertThat(donation.get("stockUpdated").asBoolean()).isFalse();
        assertThat(store.findById(id).orElseThrow().isStockUpdated()).isFalse();

        // Still failing: the job keeps it pending and counts the attempt.
        retryJob.run();
        assertThat(store.findById(id).orElseThrow().isStockUpdated()).isFalse();
        assertThat(store.findById(id).orElseThrow().getStockRetries()).isEqualTo(1);

        // Stock is back.
        wireMock.resetMappings();
        wireMock.stubFor(WireMock.post(TOKEN_PATH).willReturn(okJson("{\"access_token\":\"service-token\",\"expires_in\":300}")));
        stockAnswers(200);
        retryJob.run();

        Donation done = store.findById(id).orElseThrow();
        assertThat(done.isStockUpdated()).isTrue();
        assertThat(done.getStockRetries()).isEqualTo(1);
        // Same donationId every time (Stock is idempotent on it); the job used the service account token.
        wireMock.verify(3, postRequestedFor(urlEqualTo(STOCK_PATH))
                .withRequestBody(matchingJsonPath("$.donationId", equalTo(id))));
        wireMock.verify(2, postRequestedFor(urlEqualTo(STOCK_PATH))
                .withRequestBody(matchingJsonPath("$.donationId", equalTo(id)))
                .withHeader(HttpHeaders.AUTHORIZATION, equalTo("Bearer service-token")));
        mvc.perform(get("/api/donations/" + id)).andExpect(jsonPath("$.stockUpdated").value(true));

        // Nothing left to retry.
        wireMock.resetRequests();
        retryJob.run();
        wireMock.verify(0, postRequestedFor(urlEqualTo(STOCK_PATH))
                .withRequestBody(matchingJsonPath("$.donationId", equalTo(id))));
    }

    @Test
    void slowStockTimesOutIntoTheFallback() throws Exception {
        wireMock.stubFor(WireMock.post(STOCK_PATH).willReturn(okJson("{}").withFixedDelay(4000)));
        JsonNode donation = recordDonation(103);
        assertThat(donation.get("stockUpdated").asBoolean()).isFalse();
    }

    @Test
    void eligibilityAfterADonation() throws Exception {
        stockAnswers(200);
        recordDonation(105);
        mvc.perform(get("/api/donations/donor/105/eligibility"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(false))
                .andExpect(jsonPath("$.lastDonationDate").isNotEmpty())
                .andExpect(jsonPath("$.nextEligibleDate").isNotEmpty());
        mvc.perform(post("/api/donations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"donorId\":105,\"siteId\":2,\"bloodGroup\":\"O-\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Donor not eligible"));
        mvc.perform(get("/api/donations/donor/999/eligibility"))
                .andExpect(jsonPath("$.eligible").value(true))
                .andExpect(jsonPath("$.lastDonationDate").value(org.hamcrest.Matchers.nullValue()));
    }
}
