package com.medilink.matching;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.MappingBuilder;
import com.github.tomakehurst.wiremock.http.Fault;
import com.medilink.matching.model.Alert;
import com.medilink.matching.security.OwnershipGuard;
import com.medilink.matching.store.MatchStore;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static com.medilink.matching.model.BloodGroup.O_NEG;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Ownership rule with security ON: real Keycloak role mapping (tokens decoded by a stub JwtDecoder),
 * real Feign UserClient + circuit breaker + token relay, User stubbed by WireMock.
 */
@SpringBootTest(properties = "medilink.security.enabled=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OwnershipIntegrationTest {

    private static final String DONOR = "Bearer donor-token";   // sub "donor" = MediLink user 5
    private static final String HOSPITAL = "Bearer hospital-token";
    private static final String ADMIN = "Bearer admin-token";
    private static final String ME = "/api/users/me";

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

    @MockitoBean
    JwtDecoder jwtDecoder;

    @Autowired
    MockMvc mvc;

    @Autowired
    MatchStore store;

    @Autowired
    OwnershipGuard ownershipGuard;

    @Autowired
    Resilience4JCircuitBreakerFactory circuitBreakers;

    private String alert5;
    private String alert6;

    @BeforeEach
    void reset() {
        WM.resetAll();
        ownershipGuard.clearCache();
        circuitBreakers.getCircuitBreakerRegistry().getAllCircuitBreakers().forEach(CircuitBreaker::reset);
        when(jwtDecoder.decode(anyString())).thenAnswer(inv -> {
            String token = inv.getArgument(0);
            String role = token.substring(0, token.indexOf('-'));
            return Jwt.withTokenValue(token).header("alg", "none").subject(role)
                    .claim("realm_access", Map.of("roles", List.of(role))).build();
        });
        alert5 = alert(5L);
        alert6 = alert(6L);
    }

    @Test
    void donorReadsAndMarksHisOwnAlerts() throws Exception {
        stubMe(5);
        mvc.perform(get("/api/matching/donor/5/alerts").header("Authorization", DONOR))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == '" + alert5 + "')]").exists());
        mvc.perform(patch("/api/matching/donor/5/alerts/" + alert5 + "/read").header("Authorization", DONOR))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));
        // token relayed to User, and the id cached per JWT sub (one call for two requests)
        WM.verify(1, getRequestedFor(urlEqualTo(ME)).withHeader("Authorization", equalTo(DONOR)));
    }

    @Test
    void donorCannotTouchAnotherDonorsAlerts() throws Exception {
        stubMe(5);
        mvc.perform(get("/api/matching/donor/6/alerts").header("Authorization", DONOR))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
        mvc.perform(patch("/api/matching/donor/6/alerts/" + alert6 + "/read").header("Authorization", DONOR))
                .andExpect(status().isForbidden());
        // still unread
        mvc.perform(get("/api/matching/donor/6/alerts").header("Authorization", ADMIN))
                .andExpect(jsonPath("$[?(@.id == '" + alert6 + "')].read").value(false));
    }

    @Test
    void donorWithoutProfileIs403() throws Exception {
        WM.stubFor(meGet().willReturn(aResponse().withStatus(404)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"title\":\"User not found\",\"status\":404}")));
        mvc.perform(get("/api/matching/donor/5/alerts").header("Authorization", DONOR))
                .andExpect(status().isForbidden());
    }

    @Test
    void userDownIs503() throws Exception {
        WM.stubFor(meGet().willReturn(serverError()));
        mvc.perform(get("/api/matching/donor/5/alerts").header("Authorization", DONOR))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"))
                .andExpect(jsonPath("$.detail").value("User service unavailable"));

        WM.stubFor(meGet().willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));
        mvc.perform(patch("/api/matching/donor/5/alerts/" + alert5 + "/read").header("Authorization", DONOR))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void hospitalAndAdminBypassTheCheck() throws Exception {
        mvc.perform(get("/api/matching/donor/6/alerts").header("Authorization", HOSPITAL))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/matching/donor/6/alerts/" + alert6 + "/read").header("Authorization", ADMIN))
                .andExpect(status().isOk());
        WM.verify(0, getRequestedFor(urlEqualTo(ME)));
    }

    private String alert(Long donorId) {
        String id = UUID.randomUUID().toString();
        store.addAlertIfAbsent(new Alert(id, "req-" + id, donorId, 2L, "Hôpital Charles Nicolle", O_NEG,
                "CRITICAL", 1.5, Instant.now(), false));
        return id;
    }

    private static MappingBuilder meGet() {
        return com.github.tomakehurst.wiremock.client.WireMock.get(urlEqualTo(ME));
    }

    private static void stubMe(long id) {
        WM.stubFor(meGet().willReturn(okJson("{\"id\":" + id
                + ",\"keycloakId\":\"donor\",\"firstName\":\"Amira\",\"role\":\"DONOR\",\"bloodGroup\":\"O-\"}")));
    }
}
