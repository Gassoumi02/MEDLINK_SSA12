package com.medilink.appointment.client;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.repository.AppointmentRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.LocalDateTime;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Donation answers after the Donation time limit (shortened to 1 s here; 10 s by default).
 * The record call times out, then Appointment reconciles with the donor's history
 * (GET /api/donations/donor/{donorId}): found → recorded:true + note, lookup failed → recorded:false "may still...".
 * The 2.5 s delay is also below the 3 s default of the other clients, which proves the Donation record call
 * uses its own time limiter instance (DonationClientrecordNewDonation).
 */
@SpringBootTest(properties = {"medilink.security.enabled=false", "medilink.clients.donation-timeout=1s"})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class DonationTimeoutIntegrationTest {

    private static final int DELAY_MS = 2500;

    static final WireMockServer remote = new WireMockServer(options().dynamicPort());

    static {
        remote.start();
    }

    @DynamicPropertySource
    static void urls(DynamicPropertyRegistry registry) {
        registry.add("medilink.clients.matching-service-url", remote::baseUrl);
        registry.add("medilink.clients.user-service-url", remote::baseUrl);
        registry.add("medilink.clients.donation-service-url", remote::baseUrl);
    }

    @AfterAll
    static void stop() {
        remote.stop();
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    AppointmentRepository repository;

    @Autowired
    Resilience4JCircuitBreakerFactory circuitBreakers;

    @BeforeEach
    void reset() {
        remote.resetAll();
        repository.deleteAll();
        circuitBreakers.getCircuitBreakerRegistry().getAllCircuitBreakers().forEach(CircuitBreaker::reset);
        remote.stubFor(get(urlEqualTo("/api/users/5")).willReturn(okJson(
                "{\"id\":5,\"role\":\"DONOR\",\"bloodGroup\":\"O-\"}")));
    }

    @Test
    void timedOutRecordFoundInTheHistoryIsRecordedWithANote() throws Exception {
        Appointment a = save();
        remote.stubFor(post(urlEqualTo("/api/donations")).willReturn(aResponse().withStatus(201)
                .withFixedDelay(DELAY_MS).withHeader("Content-Type", "application/json")
                .withBody("{\"id\":\"don-1\",\"donorId\":5,\"appointmentId\":" + a.getId() + ",\"stockUpdated\":true}")));
        // Donation's history, newest first (same shape as the POST answer)
        remote.stubFor(get(urlEqualTo("/api/donations/donor/5")).willReturn(okJson(
                "[{\"id\":\"don-1\",\"donorId\":5,\"siteId\":2,\"requestId\":\"req-1\",\"appointmentId\":" + a.getId()
                        + ",\"bloodGroup\":\"O-\",\"quantity\":1,\"stockUpdated\":true,\"stockRetries\":0},"
                        + "{\"id\":\"older\",\"donorId\":5,\"siteId\":2,\"appointmentId\":null,\"stockUpdated\":true}]")));

        mvc.perform(complete(a))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(true))
                .andExpect(jsonPath("$.donation.donationId").value("don-1"))
                .andExpect(jsonPath("$.donation.stockUpdated").value(true))
                .andExpect(jsonPath("$.donation.note").value("confirmed after a slow response"))
                .andExpect(jsonPath("$.donation.reason").doesNotExist());
        remote.verify(1, getRequestedFor(urlEqualTo("/api/donations/donor/5")));
        assertCompleted(a);
    }

    @Test
    void timedOutRecordWithFailedLookupSaysItMayStillBeRecorded() throws Exception {
        Appointment a = save();
        remote.stubFor(post(urlEqualTo("/api/donations")).willReturn(aResponse().withStatus(201)
                .withFixedDelay(DELAY_MS).withHeader("Content-Type", "application/json")
                .withBody("{\"id\":\"don-1\",\"donorId\":5,\"appointmentId\":" + a.getId() + ",\"stockUpdated\":true}")));
        remote.stubFor(get(urlEqualTo("/api/donations/donor/5")).willReturn(serverError()));

        mvc.perform(complete(a))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(false))
                .andExpect(jsonPath("$.donation.reason").value("Donation service unavailable, the donation may "
                        + "still have been recorded; check the donor's history"))
                .andExpect(jsonPath("$.donation.donationId").doesNotExist());
        assertCompleted(a);
    }

    private void assertCompleted(Appointment a) {
        assertThat(repository.findById(a.getId()).orElseThrow().getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
    }

    private Appointment save() {
        LocalDateTime start = LocalDateTime.of(2026, 11, 24, 9, 0);
        return repository.save(Appointment.builder().donorId(5L).requestId("req-1").siteId(2L)
                .slotStart(start).slotEnd(start.plusMinutes(30)).status(AppointmentStatus.BOOKED).build());
    }

    private static MockHttpServletRequestBuilder complete(Appointment a) {
        return patch("/api/appointments/" + a.getId() + "/complete")
                .contentType(MediaType.APPLICATION_JSON).content("{\"recordDonation\":true}");
    }
}
