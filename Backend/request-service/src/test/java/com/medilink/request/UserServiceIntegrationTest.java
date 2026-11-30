package com.medilink.request;

import com.github.tomakehurst.wiremock.http.Fault;
import com.github.tomakehurst.wiremock.junit5.WireMockExtension;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.repository.BloodRequestRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full application (embedded MongoDB, real Feign client + Resilience4j circuit breaker, security on)
 * against a WireMock stub of the User service.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class UserServiceIntegrationTest {

    private static final String TOKEN = "hospital-token";
    private static final String SITE_PATH = "/api/users/sites/2/exists";
    private static final String SITE_2 = """
            {"id":2,"exists":true,"role":"HOSPITAL","siteName":"Hôpital Charles Nicolle",
             "latitude":36.8024,"longitude":10.1625}
            """;
    private static final String CREATE_JSON = """
            {"siteId":2,"bloodGroup":"O-","quantity":4,"urgency":"CRITICAL","notes":"urgent"}
            """;

    @RegisterExtension
    static WireMockExtension userService = WireMockExtension.newInstance()
            .options(wireMockConfig().dynamicPort())
            .build();

    @DynamicPropertySource
    static void userServiceUrl(DynamicPropertyRegistry registry) {
        registry.add("medilink.clients.user-service-url", userService::baseUrl);
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    BloodRequestRepository repository;

    @Autowired
    CircuitBreakerRegistry circuitBreakers;

    @MockitoBean
    JwtDecoder jwtDecoder;

    @BeforeEach
    void setUp() {
        repository.deleteAll();
        circuitBreakers.getAllCircuitBreakers().forEach(CircuitBreaker::reset);
        Instant now = Instant.now();
        when(jwtDecoder.decode(TOKEN)).thenReturn(Jwt.withTokenValue(TOKEN)
                .header("alg", "none").subject("kc-hospital")
                .claim("realm_access", Map.of("roles", List.of("hospital")))
                .issuedAt(now).expiresAt(now.plusSeconds(3600)).build());
    }

    @Test
    void knownSiteGivesOpenRequestWithPositionAndRelaysToken() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson(SITE_2)));

        String id = idOf(create()
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$.latitude").value(36.8024))
                .andExpect(jsonPath("$.longitude").value(10.1625)));

        // Token relay: the User service received the caller's JWT.
        userService.verify(getRequestedFor(urlEqualTo(SITE_PATH))
                .withHeader("Authorization", equalTo("Bearer " + TOKEN)));

        mvc.perform(get("/api/requests/" + id).header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bloodGroup").value("O-"));
        mvc.perform(get("/api/requests/urgent").header("Authorization", "Bearer " + TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id));
    }

    @Test
    void unknownSiteIs400AndNothingSaved() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson(
                "{\"id\":2,\"exists\":false,\"role\":null,\"siteName\":null,\"latitude\":null,\"longitude\":null}")));

        create().andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Site 2 not found"));
        assertThat(repository.count()).isZero();
    }

    @Test
    void userService500GivesToVerify() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(serverError()));

        create().andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("TO_VERIFY"))
                .andExpect(jsonPath("$.latitude").isEmpty())
                .andExpect(jsonPath("$.siteName").isEmpty());
        assertThat(repository.findByStatus(RequestStatus.TO_VERIFY)).hasSize(1);
    }

    @Test
    void userServiceConnectionFailureGivesToVerify() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));

        create().andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("TO_VERIFY"));
    }

    @Test
    void userServiceTooSlowGivesToVerify() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson(SITE_2).withFixedDelay(3500)));

        create().andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("TO_VERIFY"));
    }

    @Test
    void verifyStaysToVerifyWhileDownThenOpensWhenBack() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(serverError()));
        String id = idOf(create().andExpect(jsonPath("$.status").value("TO_VERIFY")));

        verify(id).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"));
        assertThat(repository.findById(id).map(BloodRequest::getStatus)).contains(RequestStatus.TO_VERIFY);

        userService.resetAll();
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson(SITE_2)));
        verify(id).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.latitude").value(36.8024));
    }

    @Test
    void verifyCancelsWhenSiteNoLongerExists() throws Exception {
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(serverError()));
        String id = idOf(create());

        userService.resetAll();
        userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson("{\"id\":2,\"exists\":false}")));
        verify(id).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void openCircuitStillGivesToVerify() throws Exception {
        try {
            userService.stubFor(WireMock_get(SITE_PATH).willReturn(okJson(SITE_2)));
            // Breakers are created on first use: make one successful call, then force the circuit open.
            create().andExpect(jsonPath("$.status").value("OPEN"));
            circuitBreakers.getAllCircuitBreakers().forEach(CircuitBreaker::transitionToForcedOpenState);
            userService.resetRequests();

            create().andExpect(status().isCreated())
                    .andExpect(jsonPath("$.status").value("TO_VERIFY"));
            userService.verify(0, getRequestedFor(urlEqualTo(SITE_PATH)));
        } finally {
            circuitBreakers.getAllCircuitBreakers().forEach(CircuitBreaker::reset);
        }
    }

    private ResultActions create() throws Exception {
        return mvc.perform(post("/api/requests").header("Authorization", "Bearer " + TOKEN)
                .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON));
    }

    private ResultActions verify(String id) throws Exception {
        return mvc.perform(post("/api/requests/" + id + "/verify").header("Authorization", "Bearer " + TOKEN));
    }

    private static String idOf(ResultActions result) throws Exception {
        String body = result.andReturn().getResponse().getContentAsString();
        return com.jayway.jsonpath.JsonPath.read(body, "$.id");
    }

    /** WireMock's get() clashes with MockMvc's get(). */
    private static com.github.tomakehurst.wiremock.client.MappingBuilder WireMock_get(String path) {
        return com.github.tomakehurst.wiremock.client.WireMock.get(urlEqualTo(path));
    }
}
