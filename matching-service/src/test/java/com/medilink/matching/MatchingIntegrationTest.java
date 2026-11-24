package com.medilink.matching;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.http.Fault;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.lessThan;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Full application with real Feign clients, circuit breakers and token relay.
 * One WireMock server stands in for request-service, user-service and donation-service.
 * Security is disabled here (covered by MatchingControllerTest); an Authorization header is still
 * sent to prove it is relayed to every downstream call.
 */
@SpringBootTest(properties = "medilink.security.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MatchingIntegrationTest {

    static final String REQ = "demo-o-neg-charles-nicolle";
    static final String TOKEN = "Bearer test-token-123";

    static final WireMockServer WM = new WireMockServer(wireMockConfig().dynamicPort());

    static {
        WM.start();
    }

    @DynamicPropertySource
    static void clients(DynamicPropertyRegistry registry) {
        registry.add("medilink.clients.request-service-url", WM::baseUrl);
        registry.add("medilink.clients.user-service-url", WM::baseUrl);
        registry.add("medilink.clients.donation-service-url", WM::baseUrl);
    }

    @AfterAll
    static void stop() {
        WM.stop();
    }

    @Autowired
    MockMvc mvc;

    @BeforeEach
    void reset() {
        WM.resetAll();
    }

    @Test
    void happyPathRanksNearestFirstAlertsAndNotifies() throws Exception {
        stubRequest(REQ, "O-");
        stubOnegDonors();
        stubAllEligible();

        match(REQ)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(REQ))
                .andExpect(jsonPath("$.bloodGroup").value("O-"))
                .andExpect(jsonPath("$.compatibleGroups.length()").value(1))
                .andExpect(jsonPath("$.compatibleGroups[0]").value("O-"))
                .andExpect(jsonPath("$.donors.length()").value(4))
                .andExpect(jsonPath("$.donors[0].donorId").value(5))
                .andExpect(jsonPath("$.donors[0].firstName").value("Amira"))
                .andExpect(jsonPath("$.donors[0].city").value("Tunis"))
                .andExpect(jsonPath("$.donors[0].distanceKm").value(allOf(greaterThan(1.5), lessThan(2.0))))
                .andExpect(jsonPath("$.donors[1].donorId").value(6))
                .andExpect(jsonPath("$.donors[2].donorId").value(7))
                .andExpect(jsonPath("$.donors[3].donorId").value(15))
                .andExpect(jsonPath("$.donors[3].distanceKm").value(greaterThan(100.0)))
                .andExpect(jsonPath("$.alertsSent").value(4))
                .andExpect(jsonPath("$.warning").isEmpty())
                .andExpect(jsonPath("$.matchedAt").exists());

        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors", REQ))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donors[0].donorId").value(5));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/donor/5/alerts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].requestId").value(REQ))
                .andExpect(jsonPath("$[0].siteId").value(2))
                .andExpect(jsonPath("$[0].siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$[0].bloodGroup").value("O-"))
                .andExpect(jsonPath("$[0].urgency").value("CRITICAL"))
                .andExpect(jsonPath("$[0].read").value(false));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors/5/notified", REQ))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(REQ))
                .andExpect(jsonPath("$.donorId").value(5))
                .andExpect(jsonPath("$.notified").value(true));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors/8/notified", REQ))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.notified").value(false));

        // Idempotent: same request again, result replaced, no new alert.
        match(REQ).andExpect(status().isOk()).andExpect(jsonPath("$.alertsSent").value(0))
                .andExpect(jsonPath("$.donors.length()").value(4));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/donor/5/alerts")).andExpect(jsonPath("$.length()").value(1));

        // Blood groups sent as labels, token relayed to every service.
        WM.verify(getRequestedFor(urlPathEqualTo("/api/users/donors"))
                .withQueryParam("bloodGroups", equalTo("O-")));
        WM.verify(getRequestedFor(urlEqualTo("/api/requests/" + REQ)).withHeader("Authorization", equalTo(TOKEN)));
        WM.verify(getRequestedFor(urlPathEqualTo("/api/users/donors")).withHeader("Authorization", equalTo(TOKEN)));
        WM.verify(8, getRequestedFor(urlPathMatching("/api/donations/donor/\\d+/eligibility"))
                .withHeader("Authorization", equalTo(TOKEN)));
    }

    @Test
    void plusSignOfBloodGroupsIsEncoded() throws Exception {
        stubRequest("req-a-pos", "A+");
        WM.stubFor(get(urlPathEqualTo("/api/users/donors")).willReturn(okJson("[]")));

        match("req-a-pos").andExpect(status().isOk())
                .andExpect(jsonPath("$.compatibleGroups").value(org.hamcrest.Matchers.contains("A+", "A-", "O+", "O-")))
                .andExpect(jsonPath("$.donors.length()").value(0));

        WM.verify(getRequestedFor(urlPathEqualTo("/api/users/donors"))
                .withQueryParam("bloodGroups", equalTo("A+,A-,O+,O-")));
        // On the wire "+" must be %2B, or user-service would read it as a space.
        String rawUrl = WM.findAll(getRequestedFor(urlPathEqualTo("/api/users/donors"))).get(0).getUrl();
        org.assertj.core.api.Assertions.assertThat(rawUrl).contains("A%2B").doesNotContain("A+");
    }

    @Test
    void limitCutsTheList() throws Exception {
        stubRequest("req-limit", "O-");
        stubOnegDonors();
        stubAllEligible();

        mvc.perform(post("/api/matching/{r}", "req-limit").param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donors.length()").value(2))
                .andExpect(jsonPath("$.donors[0].donorId").value(5))
                .andExpect(jsonPath("$.donors[1].donorId").value(6));
    }

    @Test
    void requestServiceErrorGives503() throws Exception {
        WM.stubFor(get(urlPathMatching("/api/requests/.*")).willReturn(serverError()));

        match("req-down")
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Matching postponed"))
                .andExpect(jsonPath("$.detail").value("Matching postponed: request service unavailable"));
        WM.verify(0, getRequestedFor(urlPathEqualTo("/api/users/donors")));
    }

    @Test
    void requestServiceConnectionFailureGives503() throws Exception {
        WM.stubFor(get(urlPathMatching("/api/requests/.*"))
                .willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));

        match("req-reset")
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Matching postponed: request service unavailable"));
    }

    @Test
    void userServiceErrorGives503() throws Exception {
        stubRequest("req-user-down", "O-");
        WM.stubFor(get(urlPathEqualTo("/api/users/donors")).willReturn(serverError()));

        match("req-user-down")
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Matching postponed: user service unavailable"));
        WM.verify(0, getRequestedFor(urlPathMatching("/api/donations/.*")));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors", "req-user-down")).andExpect(status().isNotFound());
    }

    @Test
    void donationServiceErrorGivesNoDonorAndAWarning() throws Exception {
        stubRequest("req-donation-down", "O-");
        stubOnegDonors();
        WM.stubFor(get(urlPathMatching("/api/donations/donor/\\d+/eligibility")).willReturn(serverError()));

        match("req-donation-down")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donors.length()").value(0))
                .andExpect(jsonPath("$.alertsSent").value(0))
                .andExpect(jsonPath("$.warning")
                        .value("Donation service unavailable: no donor proposed until it is back"));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors/5/notified", "req-donation-down"))
                .andExpect(jsonPath("$.notified").value(false));
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/{r}/donors", "req-donation-down"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.warning").exists());
    }

    @Test
    void ineligibleDonorsAreLeftOut() throws Exception {
        stubRequest("req-eligibility", "O-");
        stubOnegDonors();
        stubAllEligible();
        WM.stubFor(get(urlEqualTo("/api/donations/donor/5/eligibility")).willReturn(okJson(
                "{\"donorId\":5,\"eligible\":false,\"lastDonationDate\":\"2026-11-01\",\"nextEligibleDate\":\"2027-01-01\"}")));

        match("req-eligibility")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donors[0].donorId").value(6))
                .andExpect(jsonPath("$.donors.length()").value(3));
    }

    @Test
    void unknownRequestIs404AndNotOpenIs409() throws Exception {
        WM.stubFor(get(urlEqualTo("/api/requests/missing")).willReturn(aResponse().withStatus(404)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"title\":\"Request not found\",\"status\":404}")));
        WM.stubFor(get(urlEqualTo("/api/requests/to-verify")).willReturn(okJson("""
                {"id":"to-verify","siteId":2,"siteName":null,"latitude":null,"longitude":null,
                 "bloodGroup":"O-","quantity":1,"urgency":"HIGH","status":"TO_VERIFY"}""")));

        match("missing").andExpect(status().isNotFound()).andExpect(jsonPath("$.title").value("Request not found"));
        match("to-verify").andExpect(status().isConflict());
    }

    @Test
    void neverMatchedIs404AndUnknownDonorHasNoAlerts() throws Exception {
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/never-matched/donors")).andExpect(status().isNotFound());
        mvc.perform(MockMvcRequestBuilders.get("/api/matching/donor/999/alerts"))
                .andExpect(status().isOk())
                .andExpect(content().json("[]"));
    }

    private ResultActions match(String requestId) throws Exception {
        return mvc.perform(post("/api/matching/{r}", requestId).header("Authorization", TOKEN));
    }

    private static void stubRequest(String id, String bloodGroup) {
        WM.stubFor(get(urlEqualTo("/api/requests/" + id)).willReturn(okJson("""
                {"id":"%s","siteId":2,"siteName":"Hôpital Charles Nicolle","latitude":36.8024,"longitude":10.1625,
                 "bloodGroup":"%s","quantity":4,"urgency":"CRITICAL","status":"OPEN","notes":"demo","neededBy":null,
                 "createdAt":"2026-11-23T08:00:00Z","updatedAt":"2026-11-23T08:00:00Z"}""".formatted(id, bloodGroup))));
    }

    /** The 4 O- demo donors of user-service, in no particular order. */
    private static void stubOnegDonors() {
        WM.stubFor(get(urlPathEqualTo("/api/users/donors")).willReturn(okJson("""
                [{"id":15,"firstName":"Sami","lastName":"Bouazizi","bloodGroup":"O-","latitude":35.8256,"longitude":10.6084,"city":"Sousse"},
                 {"id":7,"firstName":"Sarra","lastName":"Mejri","bloodGroup":"O-","latitude":36.7470,"longitude":10.2150,"city":"Ben Arous"},
                 {"id":5,"firstName":"Amira","lastName":"Trabelsi","bloodGroup":"O-","latitude":36.8065,"longitude":10.1815,"city":"Tunis"},
                 {"id":6,"firstName":"Youssef","lastName":"Ben Salah","bloodGroup":"O-","latitude":36.8530,"longitude":10.1950,"city":"Ariana"}]""")));
    }

    private static void stubAllEligible() {
        WM.stubFor(get(urlPathMatching("/api/donations/donor/\\d+/eligibility")).willReturn(okJson(
                "{\"donorId\":0,\"eligible\":true,\"lastDonationDate\":null,\"nextEligibleDate\":null}")));
    }
}
