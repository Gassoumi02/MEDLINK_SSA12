package com.medilink.appointment.controller;

import com.medilink.appointment.config.SecurityConfig;
import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.dto.SlotResponse;
import com.medilink.appointment.exception.AppointmentNotFoundException;
import com.medilink.appointment.exception.BookingConflictException;
import com.medilink.appointment.exception.InvalidSlotException;
import com.medilink.appointment.exception.MatchingUnavailableException;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.security.AccessGuard;
import com.medilink.appointment.service.AppointmentService;
import com.medilink.appointment.service.AppointmentCompletionService;
import com.medilink.appointment.dto.CompleteRequest;
import com.medilink.appointment.dto.CompletionResponse;
import com.medilink.appointment.dto.DonationOutcome;
import com.medilink.appointment.exception.UserServiceUnavailableException;
import com.medilink.appointment.security.OwnershipGuard;
import org.springframework.security.access.AccessDeniedException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(AppointmentController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class AppointmentControllerTest {

    private static final String BOOKING_JSON = """
            {"donorId":5,"requestId":"demo-o-neg-charles-nicolle","siteId":2,
             "slotStart":"2026-11-24T09:00:00","notes":"first donation"}
            """;

    @Autowired
    MockMvc mvc;

    @MockitoBean
    AppointmentService service;

    @MockitoBean
    AppointmentCompletionService completion;

    @MockitoBean
    JwtDecoder jwtDecoder;

    // ---------- 401 ----------

    @Test
    void everyEndpointNeedsAToken() throws Exception {
        List<MockHttpServletRequestBuilder> calls = List.of(
                post("/api/appointments").contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON),
                get("/api/appointments/1"),
                get("/api/appointments/donor/5"),
                get("/api/appointments/site/2"),
                get("/api/appointments/site/2/slots"),
                patch("/api/appointments/1/cancel"),
                patch("/api/appointments/1/complete"),
                patch("/api/appointments/1/no-show"));
        for (MockHttpServletRequestBuilder call : calls) {
            mvc.perform(call).andExpect(status().isUnauthorized());
        }
        verifyNoInteractions(service);
    }

    @Test
    void healthAndDocsArePublic() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotEqualTo(401));
    }

    // ---------- booking: donor, admin ----------

    @ParameterizedTest
    @ValueSource(strings = {"donor", "admin"})
    void donorAndAdminCanBook(String role) throws Exception {
        when(service.book(any())).thenReturn(response(7L, AppointmentStatus.BOOKED));
        mvc.perform(post("/api/appointments").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/appointments/7"))
                .andExpect(jsonPath("$.status").value("BOOKED"))
                .andExpect(jsonPath("$.slotStart").value("2026-11-24T09:00:00"))
                .andExpect(jsonPath("$.slotEnd").value("2026-11-24T09:30:00"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy"})
    void sitesCannotBook(String role) throws Exception {
        mvc.perform(post("/api/appointments").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void invalidBodyIs400WithFieldErrors() throws Exception {
        mvc.perform(post("/api/appointments").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"requestId\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.donorId").exists())
                .andExpect(jsonPath("$.errors.requestId").exists())
                .andExpect(jsonPath("$.errors.siteId").exists())
                .andExpect(jsonPath("$.errors.slotStart").exists());
        verifyNoInteractions(service);
    }

    @Test
    void invalidSlotIs400() throws Exception {
        when(service.book(any())).thenThrow(new InvalidSlotException("Slot must be in the future: x"));
        mvc.perform(post("/api/appointments").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Invalid slot"));
    }

    @Test
    void conflictsAre409() throws Exception {
        when(service.book(any())).thenThrow(BookingConflictException.notNotified(5L, "r1"));
        mvc.perform(post("/api/appointments").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Donor 5 was not notified for request r1"));
    }

    @Test
    void matchingDownIs503() throws Exception {
        when(service.book(any())).thenThrow(new MatchingUnavailableException());
        mvc.perform(post("/api/appointments").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail")
                        .value("Booking refused: matching service unavailable, please try again later"));
    }

    // ---------- reads ----------

    @ParameterizedTest
    @ValueSource(strings = {"donor", "hospital", "pharmacy", "admin"})
    void anyAuthenticatedUserReadsAppointmentsDonorListAndSlots(String role) throws Exception {
        when(service.getById(7L)).thenReturn(response(7L, AppointmentStatus.BOOKED));
        when(service.byDonor(5L)).thenReturn(List.of(response(7L, AppointmentStatus.BOOKED)));
        when(service.slots(2L, LocalDate.of(2026, 11, 24))).thenReturn(List.of(new SlotResponse(
                LocalDateTime.of(2026, 11, 24, 8, 0), LocalDateTime.of(2026, 11, 24, 8, 30), 2)));

        mvc.perform(get("/api/appointments/7").with(as(role)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(7));
        mvc.perform(get("/api/appointments/donor/5").with(as(role)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].donorId").value(5));
        mvc.perform(get("/api/appointments/site/2/slots").param("date", "2026-11-24").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].start").value("2026-11-24T08:00:00"))
                .andExpect(jsonPath("$[0].end").value("2026-11-24T08:30:00"))
                .andExpect(jsonPath("$[0].remaining").value(2));
    }

    @Test
    void unknownAppointmentIs404() throws Exception {
        when(service.getById(9L)).thenThrow(new AppointmentNotFoundException(9L));
        mvc.perform(get("/api/appointments/9").with(as("donor")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Appointment not found"));
    }

    @Test
    void siteListIsForSitesAndAdmin() throws Exception {
        mvc.perform(get("/api/appointments/site/2").with(as("donor"))).andExpect(status().isForbidden());
        verify(service, never()).bySite(any(), any());

        when(service.bySite(eq(2L), any())).thenReturn(List.of(response(7L, AppointmentStatus.BOOKED)));
        for (String role : List.of("hospital", "pharmacy", "admin")) {
            mvc.perform(get("/api/appointments/site/2").param("date", "2026-11-24").with(as(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].siteId").value(2));
        }
        verify(service, times(3)).bySite(2L, LocalDate.of(2026, 11, 24));
    }

    @Test
    void badDateIs400() throws Exception {
        mvc.perform(get("/api/appointments/site/2/slots").param("date", "24/11/2026").with(as("donor")))
                .andExpect(status().isBadRequest());
    }

    // ---------- transitions ----------

    @Test
    void cancelIsForDonorAndAdmin() throws Exception {
        when(service.cancel(7L)).thenReturn(response(7L, AppointmentStatus.CANCELLED));
        for (String role : List.of("hospital", "pharmacy")) {
            mvc.perform(patch("/api/appointments/7/cancel").with(as(role))).andExpect(status().isForbidden());
        }
        for (String role : List.of("donor", "admin")) {
            mvc.perform(patch("/api/appointments/7/cancel").with(as(role)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        }
        verify(service, times(2)).cancel(7L);
    }

    @Test
    void completeIsForHospitalAndAdmin() throws Exception {
        when(completion.complete(7L, null)).thenReturn(completed(7L, null));
        for (String role : List.of("donor", "pharmacy")) {
            mvc.perform(patch("/api/appointments/7/complete").with(as(role))).andExpect(status().isForbidden());
        }
        for (String role : List.of("hospital", "admin")) {
            mvc.perform(patch("/api/appointments/7/complete").with(as(role)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("COMPLETED"));
        }
        verify(completion, times(2)).complete(7L, null);
    }

    @Test
    void noShowIsForHospitalAndAdmin() throws Exception {
        when(service.noShow(7L)).thenReturn(response(7L, AppointmentStatus.NO_SHOW));
        for (String role : List.of("donor", "pharmacy")) {
            mvc.perform(patch("/api/appointments/7/no-show").with(as(role))).andExpect(status().isForbidden());
        }
        for (String role : List.of("hospital", "admin")) {
            mvc.perform(patch("/api/appointments/7/no-show").with(as(role)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("NO_SHOW"));
        }
        verify(service, times(2)).noShow(7L);
    }

    @Test
    void invalidTransitionIs409() throws Exception {
        when(service.cancel(7L)).thenThrow(BookingConflictException.transition(7L,
                AppointmentStatus.COMPLETED, AppointmentStatus.CANCELLED));
        mvc.perform(patch("/api/appointments/7/cancel").with(as("donor")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Invalid status transition"));
    }

    @Test
    void keycloakRealmRolesAreMapped() throws Exception {
        // Real converter: realm_access.roles = ["hospital"] must give ROLE_HOSPITAL.
        when(completion.complete(3L, null)).thenReturn(completed(3L, null));
        mvc.perform(patch("/api/appointments/3/complete").with(jwt()
                        .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("hospital"))))
                        .authorities(SecurityConfig::realmRoles)))
                .andExpect(status().isOk());
    }

    @Test
    void tokenWithoutRolesIsForbiddenForRoleEndpoints() throws Exception {
        mvc.perform(post("/api/appointments").with(jwt().authorities(List.of()))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isForbidden());
    }

    // ---------- complete + record the donation ----------

    @Test
    void completeWithoutBodyKeepsTheOldShape() throws Exception {
        when(completion.complete(7L, null)).thenReturn(completed(7L, null));
        mvc.perform(patch("/api/appointments/7/complete").with(as("hospital")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(7))
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.notes").value("first donation"))
                .andExpect(jsonPath("$.appointment").doesNotExist())
                .andExpect(jsonPath("$.donation").doesNotExist());
    }

    @Test
    void completeWithRecordDonationReturnsTheDonationObject() throws Exception {
        CompleteRequest body = new CompleteRequest(true, 2);
        when(completion.complete(7L, body)).thenReturn(completed(7L, DonationOutcome.recorded("don-1", true)));
        mvc.perform(patch("/api/appointments/7/complete").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"recordDonation\":true,\"quantity\":2}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.slotStart").value("2026-11-24T09:00:00"))
                .andExpect(jsonPath("$.donation.recorded").value(true))
                .andExpect(jsonPath("$.donation.donationId").value("don-1"))
                .andExpect(jsonPath("$.donation.stockUpdated").value(true))
                .andExpect(jsonPath("$.donation.reason").doesNotExist());
    }

    @Test
    void notRecordedDonationShowsOnlyTheReason() throws Exception {
        when(completion.complete(eq(7L), any())).thenReturn(completed(7L,
                DonationOutcome.notRecorded("Donor 5 is not eligible until 2026-12-29")));
        mvc.perform(patch("/api/appointments/7/complete").with(as("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"recordDonation\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.donation.recorded").value(false))
                .andExpect(jsonPath("$.donation.reason").value("Donor 5 is not eligible until 2026-12-29"))
                .andExpect(jsonPath("$.donation.donationId").doesNotExist());
    }

    @Test
    void invalidQuantityIs400() throws Exception {
        mvc.perform(patch("/api/appointments/7/complete").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"recordDonation\":true,\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.quantity").exists());
        verifyNoInteractions(completion);
    }

    // ---------- ownership errors ----------

    @Test
    void ownershipViolationIs403ProblemDetail() throws Exception {
        when(service.byDonor(6L)).thenThrow(new AccessDeniedException(OwnershipGuard.MESSAGE));
        mvc.perform(get("/api/appointments/donor/6").with(as("donor")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Forbidden"))
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
    }

    @Test
    void userDownDuringOwnershipCheckIs503() throws Exception {
        when(service.book(any())).thenThrow(new UserServiceUnavailableException());
        mvc.perform(post("/api/appointments").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(BOOKING_JSON))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"))
                .andExpect(jsonPath("$.detail").value("User service unavailable"));
    }

    private static CompletionResponse completed(Long id, DonationOutcome donation) {
        return new CompletionResponse(response(id, AppointmentStatus.COMPLETED), donation);
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static AppointmentResponse response(Long id, AppointmentStatus status) {
        return new AppointmentResponse(id, 5L, "demo-o-neg-charles-nicolle", 2L,
                LocalDateTime.of(2026, 11, 24, 9, 0), LocalDateTime.of(2026, 11, 24, 9, 30),
                status, "first donation", Instant.now(), Instant.now());
    }
}
