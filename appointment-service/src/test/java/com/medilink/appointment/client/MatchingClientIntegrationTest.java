package com.medilink.appointment.client;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.http.Fault;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.repository.AppointmentRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Clock;
import java.time.ZoneId;
import java.time.ZonedDateTime;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Full stack (controller, service, Feign + Resilience4j, JPA on H2) with Matching stubbed by WireMock.
 * Security is off here (covered by AppointmentControllerTest); the Authorization header is sent
 * anyway to prove the token relay.
 */
@SpringBootTest(properties = "medilink.security.enabled=false")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class MatchingClientIntegrationTest {

    private static final String TOKEN = "Bearer test-token";
    private static final String NOTIFIED_URL = "/api/matching/req-1/donors/5/notified";

    static final WireMockServer matching = new WireMockServer(options().dynamicPort());

    static {
        matching.start();
    }

    @DynamicPropertySource
    static void matchingUrl(DynamicPropertyRegistry registry) {
        registry.add("medilink.clients.matching-service-url", matching::baseUrl);
    }

    @AfterAll
    static void stop() {
        matching.stop();
    }

    @TestConfiguration
    static class FixedClock {
        /** Monday 2026-11-23 10:00 in Tunis. */
        @Bean
        @Primary
        Clock testClock() {
            ZoneId tunis = ZoneId.of("Africa/Tunis");
            return Clock.fixed(ZonedDateTime.of(2026, 11, 23, 10, 0, 0, 0, tunis).toInstant(), tunis);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    AppointmentRepository repository;

    @Autowired
    Resilience4JCircuitBreakerFactory circuitBreakers;

    @BeforeEach
    void reset() {
        matching.resetAll();
        repository.deleteAll();
        circuitBreakers.getCircuitBreakerRegistry().getAllCircuitBreakers().forEach(CircuitBreaker::reset);
    }

    @Test
    void notifiedDonorBooksAndTokenIsRelayed() throws Exception {
        stubNotified(true);

        mvc.perform(book("2026-11-24T09:00:00"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("BOOKED"))
                .andExpect(jsonPath("$.slotEnd").value("2026-11-24T09:30:00"));

        matching.verify(1, getRequestedFor(urlEqualTo(NOTIFIED_URL))
                .withHeader("Authorization", equalTo(TOKEN)));
        assertThat(repository.findAll()).singleElement()
                .satisfies(a -> assertThat(a.getStatus()).isEqualTo(AppointmentStatus.BOOKED));

        // the booked slot now has one place left
        mvc.perform(get("/api/appointments/site/2/slots").param("date", "2026-11-24"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(16))
                .andExpect(jsonPath("$[2].start").value("2026-11-24T09:00:00"))
                .andExpect(jsonPath("$[2].remaining").value(1));

        // same donor, same request again: 409 duplicate
        mvc.perform(book("2026-11-24T10:00:00"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Duplicate booking"));
    }

    @Test
    void bookedAppointmentGoesThroughTransitions() throws Exception {
        stubNotified(true);
        String body = mvc.perform(book("2026-11-24T11:30:00")).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        long id = Long.parseLong(body.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mvc.perform(patch("/api/appointments/" + id + "/complete"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("COMPLETED"));
        mvc.perform(patch("/api/appointments/" + id + "/cancel"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/appointments/donor/5"))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].status").value("COMPLETED"));
    }

    @Test
    void donorNotNotifiedIs409() throws Exception {
        stubNotified(false);
        mvc.perform(book("2026-11-24T09:00:00"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Donor 5 was not notified for request req-1"));
        assertThat(repository.count()).isZero();
    }

    @Test
    void matchingErrorIs503() throws Exception {
        matching.stubFor(notifiedGet().willReturn(serverError()));
        expect503();
    }

    @Test
    void matchingConnectionFailureIs503() throws Exception {
        matching.stubFor(notifiedGet().willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));
        expect503();
    }

    @Test
    void matchingNotFoundIs503() throws Exception {
        // Matching should always answer 200; anything else counts as "unavailable".
        matching.stubFor(notifiedGet().willReturn(notFound()));
        expect503();
    }

    @Test
    void slotRulesAreCheckedBeforeCallingMatching() throws Exception {
        mvc.perform(book("2026-11-24T16:00:00")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid slot"));
        mvc.perform(book("2026-11-22T09:00:00")).andExpect(status().isBadRequest());
        mvc.perform(book("2026-11-24T09:10:00")).andExpect(status().isBadRequest());
        matching.verify(0, getRequestedFor(anyUrl()));
    }

    private void expect503() throws Exception {
        mvc.perform(book("2026-11-24T09:00:00"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Matching service unavailable"))
                .andExpect(jsonPath("$.detail")
                        .value("Booking refused: matching service unavailable, please try again later"));
        assertThat(repository.count()).isZero();
    }

    private static com.github.tomakehurst.wiremock.client.MappingBuilder notifiedGet() {
        return com.github.tomakehurst.wiremock.client.WireMock.get(urlEqualTo(NOTIFIED_URL));
    }

    private void stubNotified(boolean notified) {
        matching.stubFor(notifiedGet().willReturn(okJson(
                "{\"requestId\":\"req-1\",\"donorId\":5,\"notified\":" + notified + "}")));
    }

    private static org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder book(String start) {
        return post("/api/appointments")
                .header("Authorization", TOKEN)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"donorId\":5,\"requestId\":\"req-1\",\"siteId\":2,\"slotStart\":\"" + start + "\"}");
    }
}
