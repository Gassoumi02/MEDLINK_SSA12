package com.medilink.appointment.client;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.MappingBuilder;
import com.github.tomakehurst.wiremock.http.Fault;
import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.repository.AppointmentRepository;
import com.medilink.appointment.security.OwnershipGuard;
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
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Full stack with security ON (real Keycloak role mapping, tokens decoded by a stub JwtDecoder) and
 * User, Donation and Matching stubbed by one WireMock server: ownership rule and complete → donation.
 */
@SpringBootTest(properties = "medilink.security.enabled=true")
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OwnershipAndCompletionIntegrationTest {

    private static final String DONOR = "Bearer donor-token";       // sub "donor", MediLink user 5
    private static final String HOSPITAL = "Bearer hospital-token";
    private static final String ADMIN = "Bearer admin-token";
    private static final String ME = "/api/users/me";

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

    @MockitoBean
    JwtDecoder jwtDecoder;

    @Autowired
    MockMvc mvc;

    @Autowired
    AppointmentRepository repository;

    @Autowired
    OwnershipGuard ownershipGuard;

    @Autowired
    Resilience4JCircuitBreakerFactory circuitBreakers;

    @BeforeEach
    void reset() {
        remote.resetAll();
        repository.deleteAll();
        ownershipGuard.clearCache();
        circuitBreakers.getCircuitBreakerRegistry().getAllCircuitBreakers().forEach(CircuitBreaker::reset);
        when(jwtDecoder.decode(anyString())).thenAnswer(inv -> {
            String token = inv.getArgument(0);
            String role = token.substring(0, token.indexOf('-'));
            return Jwt.withTokenValue(token).header("alg", "none").subject(role)
                    .claim("realm_access", Map.of("roles", List.of(role))).build();
        });
    }

    // ---------- ownership ----------

    @Test
    void donorBooksForHimself() throws Exception {
        stubMe(5);
        stubNotified(5);
        mvc.perform(book(DONOR, 5)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.donorId").value(5));
        remote.verify(1, getRequestedFor(urlEqualTo(ME)).withHeader("Authorization", equalTo(DONOR)));
    }

    @Test
    void donorBookingForAnotherDonorIs403() throws Exception {
        stubMe(6);
        mvc.perform(book(DONOR, 5))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
        remote.verify(0, getRequestedFor(urlPathMatching("/api/matching/.*")));
        assertThat(repository.count()).isZero();
    }

    @Test
    void donorReadsOnlyHisOwnList() throws Exception {
        stubMe(5);
        save(5L);
        mvc.perform(get("/api/appointments/donor/5").header("Authorization", DONOR))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].donorId").value(5));
        mvc.perform(get("/api/appointments/donor/6").header("Authorization", DONOR))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
        // the id is cached per JWT sub: User was asked once
        remote.verify(1, getRequestedFor(urlEqualTo(ME)));
    }

    @Test
    void donorCancelsOnlyHisOwnAppointment() throws Exception {
        stubMe(5);
        Appointment mine = save(5L);
        Appointment other = save(6L);
        mvc.perform(patch("/api/appointments/" + other.getId() + "/cancel").header("Authorization", DONOR))
                .andExpect(status().isForbidden());
        mvc.perform(patch("/api/appointments/" + mine.getId() + "/cancel").header("Authorization", DONOR))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        assertThat(repository.findById(other.getId()).orElseThrow().getStatus()).isEqualTo(AppointmentStatus.BOOKED);
    }

    @Test
    void donorWithoutProfileIs403() throws Exception {
        remote.stubFor(getUrl(ME).willReturn(aResponse().withStatus(404)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"title\":\"User not found\",\"status\":404}")));
        mvc.perform(get("/api/appointments/donor/5").header("Authorization", DONOR))
                .andExpect(status().isForbidden());
    }

    @Test
    void userDownIs503() throws Exception {
        remote.stubFor(getUrl(ME).willReturn(serverError()));
        mvc.perform(get("/api/appointments/donor/5").header("Authorization", DONOR))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"))
                .andExpect(jsonPath("$.detail").value("User service unavailable"));

        remote.stubFor(getUrl(ME).willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));
        mvc.perform(book(DONOR, 5)).andExpect(status().isServiceUnavailable());
        assertThat(repository.count()).isZero();
    }

    @Test
    void adminAndHospitalBypassTheCheck() throws Exception {
        stubNotified(5);
        mvc.perform(book(ADMIN, 5)).andExpect(status().isCreated());
        mvc.perform(get("/api/appointments/donor/5").header("Authorization", HOSPITAL))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/appointments/donor/9").header("Authorization", ADMIN))
                .andExpect(status().isOk());
        remote.verify(0, getRequestedFor(urlEqualTo(ME)));
    }

    // ---------- complete → donation ----------

    @Test
    void completeWithRecordDonationRecordsIt() throws Exception {
        Appointment a = save(5L);
        stubUser(5, "O-");
        remote.stubFor(donationPost().willReturn(aResponse().withStatus(201)
                .withHeader("Content-Type", "application/json")
                .withBody("{\"id\":\"don-1\",\"donorId\":5,\"siteId\":2,\"requestId\":\"req-1\",\"appointmentId\":"
                        + a.getId() + ",\"bloodGroup\":\"O-\",\"quantity\":2,\"stockUpdated\":true,\"stockRetries\":0}")));

        mvc.perform(complete(a, "{\"recordDonation\":true,\"quantity\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(a.getId()))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(true))
                .andExpect(jsonPath("$.donation.donationId").value("don-1"))
                .andExpect(jsonPath("$.donation.stockUpdated").value(true));

        remote.verify(1, postRequestedFor(urlEqualTo("/api/donations"))
                .withHeader("Authorization", equalTo(HOSPITAL))
                .withRequestBody(equalToJson("{\"donorId\":5,\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":2,"
                        + "\"requestId\":\"req-1\",\"appointmentId\":" + a.getId() + "}")));
        remote.verify(1, getRequestedFor(urlEqualTo("/api/users/5")).withHeader("Authorization", equalTo(HOSPITAL)));
        assertCompleted(a);
    }

    @Test
    void donorNotEligibleGivesRecordedFalseWithTheReason() throws Exception {
        Appointment a = save(6L);
        stubUser(6, "O-");
        remote.stubFor(donationPost().willReturn(aResponse().withStatus(409)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"type\":\"about:blank\",\"title\":\"Donor not eligible\",\"status\":409,"
                        + "\"detail\":\"Donor 6 is not eligible until 2026-12-29\",\"instance\":\"/api/donations\","
                        + "\"nextEligibleDate\":\"2026-12-29\"}")));

        mvc.perform(complete(a, "{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(false))
                .andExpect(jsonPath("$.donation.reason").value("Donor 6 is not eligible until 2026-12-29"));
        remote.verify(1, postRequestedFor(urlEqualTo("/api/donations"))
                .withRequestBody(matchingJsonPath("$.quantity", equalTo("1"))));
        assertCompleted(a);
    }

    @Test
    void donationDownGivesRecordedFalseAndTheAppointmentStaysCompleted() throws Exception {
        Appointment a = save(5L);
        stubUser(5, "O-");
        remote.stubFor(donationPost().willReturn(serverError()));
        // reconciliation: the donor's history doesn't hold this appointment → surely not recorded
        remote.stubFor(getUrl("/api/donations/donor/5").willReturn(okJson("[]")));
        mvc.perform(complete(a, "{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(false))
                .andExpect(jsonPath("$.donation.reason").value("Donation service unavailable"));
        remote.verify(1, getRequestedFor(urlEqualTo("/api/donations/donor/5"))
                .withHeader("Authorization", equalTo(HOSPITAL)));
        assertCompleted(a);

        Appointment b = save(5L);
        remote.stubFor(donationPost().willReturn(aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));
        remote.stubFor(getUrl("/api/donations/donor/5").willReturn(
                aResponse().withFault(Fault.CONNECTION_RESET_BY_PEER)));
        mvc.perform(complete(b, "{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donation.recorded").value(false))
                .andExpect(jsonPath("$.donation.reason").value("Donation service unavailable, the donation may "
                        + "still have been recorded; check the donor's history"));
        assertCompleted(b);
    }

    @Test
    void slowDonationWithinTheDonationTimeoutIsRecorded() throws Exception {
        // 4 s: beyond the 3 s default of the other clients, within the 10 s Donation read timeout and time limiter
        Appointment a = save(5L);
        stubUser(5, "O-");
        remote.stubFor(donationPost().willReturn(aResponse().withStatus(201).withFixedDelay(4000)
                .withHeader("Content-Type", "application/json")
                .withBody("{\"id\":\"don-slow\",\"donorId\":5,\"appointmentId\":" + a.getId()
                        + ",\"stockUpdated\":true}")));
        mvc.perform(complete(a, "{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donation.recorded").value(true))
                .andExpect(jsonPath("$.donation.donationId").value("don-slow"))
                .andExpect(jsonPath("$.donation.note").doesNotExist());
        remote.verify(0, getRequestedFor(urlPathMatching("/api/donations/donor/.*")));
        assertCompleted(a);
    }

    @Test
    void userDownDuringCompleteGivesRecordedFalse() throws Exception {
        Appointment a = save(5L);
        remote.stubFor(getUrl("/api/users/5").willReturn(serverError()));
        mvc.perform(complete(a, "{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(false));
        remote.verify(0, postRequestedFor(urlEqualTo("/api/donations")));
        assertCompleted(a);
    }

    @Test
    void completeWithoutBodyCallsNobody() throws Exception {
        Appointment a = save(5L);
        mvc.perform(patch("/api/appointments/" + a.getId() + "/complete").header("Authorization", HOSPITAL))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation").doesNotExist());
        Appointment b = save(5L);
        mvc.perform(complete(b, "{\"recordDonation\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.donation").doesNotExist());
        assertThat(remote.getAllServeEvents()).isEmpty();
        assertCompleted(a);
        assertCompleted(b);
    }

    @Test
    void completingTwiceIs409WithoutRemoteCalls() throws Exception {
        Appointment a = save(5L);
        mvc.perform(complete(a, null)).andExpect(status().isOk());
        mvc.perform(complete(a, "{\"recordDonation\":true}"))
                .andExpect(status().isConflict());
        assertThat(remote.getAllServeEvents()).isEmpty();
    }

    // ---------- helpers ----------

    private void assertCompleted(Appointment a) {
        assertThat(repository.findById(a.getId()).orElseThrow().getStatus()).isEqualTo(AppointmentStatus.COMPLETED);
    }

    private Appointment save(Long donorId) {
        LocalDateTime start = LocalDateTime.of(2026, 11, 24, 9, 0);
        return repository.save(Appointment.builder().donorId(donorId).requestId("req-1").siteId(2L)
                .slotStart(start).slotEnd(start.plusMinutes(30)).status(AppointmentStatus.BOOKED).build());
    }

    private static MappingBuilder getUrl(String url) {
        return com.github.tomakehurst.wiremock.client.WireMock.get(urlEqualTo(url));
    }

    private static MappingBuilder donationPost() {
        return com.github.tomakehurst.wiremock.client.WireMock.post(urlEqualTo("/api/donations"));
    }

    private void stubMe(long id) {
        remote.stubFor(getUrl(ME).willReturn(okJson(
                "{\"id\":" + id + ",\"keycloakId\":\"donor\",\"firstName\":\"Amira\",\"role\":\"DONOR\",\"bloodGroup\":\"O-\"}")));
    }

    private void stubUser(long id, String bloodGroup) {
        remote.stubFor(getUrl("/api/users/" + id).willReturn(okJson(
                "{\"id\":" + id + ",\"firstName\":\"Amira\",\"role\":\"DONOR\",\"bloodGroup\":\"" + bloodGroup
                        + "\",\"active\":true}")));
    }

    private void stubNotified(long donorId) {
        remote.stubFor(getUrl("/api/matching/req-1/donors/" + donorId + "/notified").willReturn(okJson(
                "{\"requestId\":\"req-1\",\"donorId\":" + donorId + ",\"notified\":true}")));
    }

    private static MockHttpServletRequestBuilder book(String token, long donorId) {
        return post("/api/appointments").header("Authorization", token)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"donorId\":" + donorId + ",\"requestId\":\"req-1\",\"siteId\":2,"
                        + "\"slotStart\":\"2026-11-24T09:00:00\"}");
    }

    private static MockHttpServletRequestBuilder complete(Appointment a, String body) {
        MockHttpServletRequestBuilder req = patch("/api/appointments/" + a.getId() + "/complete")
                .header("Authorization", HOSPITAL);
        return body == null ? req : req.contentType(MediaType.APPLICATION_JSON).content(body);
    }
}
