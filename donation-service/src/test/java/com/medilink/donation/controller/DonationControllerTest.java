package com.medilink.donation.controller;

import com.medilink.donation.config.SecurityConfig;
import com.medilink.donation.dto.DonationResponse;
import com.medilink.donation.dto.EligibilityResponse;
import com.medilink.donation.dto.SiteStatsResponse;
import com.medilink.donation.exception.DonationNotFoundException;
import com.medilink.donation.exception.DonorNotEligibleException;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.security.AccessGuard;
import com.medilink.donation.service.DonationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.nullValue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(DonationController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class DonationControllerTest {

    private static final String BODY = """
            {"donorId":5,"siteId":2,"bloodGroup":"O-","requestId":"demo-o-neg-charles-nicolle","notes":"ok"}
            """;
    private static final Instant AT = Instant.parse("2026-11-23T09:30:00Z");

    @Autowired
    MockMvc mvc;

    @MockitoBean
    DonationService service;

    @MockitoBean
    JwtDecoder jwtDecoder;

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject(role).claim("preferred_username", role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static DonationResponse donation(boolean stockUpdated) {
        return new DonationResponse("d1", 5L, 2L, "demo-o-neg-charles-nicolle", null, BloodGroup.O_NEG, 1,
                AT, stockUpdated, 0, "ok", AT);
    }

    // --- security ---

    @Test
    void requestsWithoutTokenAre401() throws Exception {
        mvc.perform(get("/api/donations/donor/5/eligibility")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/donations/d1")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/donations").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    @Test
    void swaggerAndHealthArePublic() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotIn(401, 403));
    }

    @Test
    void onlyHospitalAndAdminCanRecord() throws Exception {
        when(service.record(any(), any())).thenReturn(donation(true));
        for (String role : List.of("donor", "pharmacy")) {
            mvc.perform(post("/api/donations").with(as(role))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isForbidden());
        }
        for (String role : List.of("hospital", "admin")) {
            mvc.perform(post("/api/donations").with(as(role))
                            .contentType(MediaType.APPLICATION_JSON).content(BODY))
                    .andExpect(status().isCreated());
        }
        verify(service).record(any(), eq("hospital"));
        verify(service).record(any(), eq("admin"));
    }

    @Test
    void siteHistoryIsForHospitalPharmacyAdmin() throws Exception {
        when(service.bySite(2L)).thenReturn(List.of(donation(true)));
        mvc.perform(get("/api/donations/site/2").with(as("donor"))).andExpect(status().isForbidden());
        for (String role : List.of("hospital", "pharmacy", "admin")) {
            mvc.perform(get("/api/donations/site/2").with(as(role)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].id").value("d1"));
        }
    }

    @Test
    void searchAndStatsAreForHospitalAndAdmin() throws Exception {
        when(service.search(any(), any(), any(), any(), any(), anyInt())).thenReturn(List.of());
        when(service.stats(2L)).thenReturn(new SiteStatsResponse(2L, 0, Map.of()));
        for (String role : List.of("donor", "pharmacy")) {
            mvc.perform(get("/api/donations/search").with(as(role))).andExpect(status().isForbidden());
            mvc.perform(get("/api/donations/stats/site/2").with(as(role))).andExpect(status().isForbidden());
        }
        for (String role : List.of("hospital", "admin")) {
            mvc.perform(get("/api/donations/search").with(as(role))).andExpect(status().isOk());
            mvc.perform(get("/api/donations/stats/site/2").with(as(role))).andExpect(status().isOk());
        }
    }

    @Test
    void anyAuthenticatedUserCanReadEligibilityAndHistory() throws Exception {
        when(service.eligibility(5L)).thenReturn(new EligibilityResponse(5L, true, null, null));
        when(service.byDonor(5L)).thenReturn(List.of());
        when(service.getById("d1")).thenReturn(donation(true));
        for (String role : List.of("donor", "hospital", "pharmacy", "admin")) {
            mvc.perform(get("/api/donations/donor/5/eligibility").with(as(role))).andExpect(status().isOk());
            mvc.perform(get("/api/donations/donor/5").with(as(role))).andExpect(status().isOk());
            mvc.perform(get("/api/donations/d1").with(as(role))).andExpect(status().isOk());
        }
    }

    // --- JSON shapes ---

    @Test
    void eligibilityJsonMatchesTheMatchingContract() throws Exception {
        when(service.eligibility(5L)).thenReturn(new EligibilityResponse(5L, true,
                LocalDate.of(2026, 6, 1), LocalDate.of(2026, 7, 27)));
        mvc.perform(get("/api/donations/donor/5/eligibility").with(as("hospital")))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"donorId":5,"eligible":true,"lastDonationDate":"2026-06-01","nextEligibleDate":"2026-07-27"}
                        """, true));
    }

    @Test
    void neverDonatedJsonHasNullDates() throws Exception {
        when(service.eligibility(5L)).thenReturn(new EligibilityResponse(5L, true, null, null));
        mvc.perform(get("/api/donations/donor/5/eligibility").with(as("donor")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eligible").value(true))
                .andExpect(jsonPath("$.lastDonationDate").value(nullValue()))
                .andExpect(jsonPath("$.nextEligibleDate").value(nullValue()))
                .andExpect(content().json("{\"donorId\":5,\"eligible\":true,\"lastDonationDate\":null,\"nextEligibleDate\":null}", true))
                .andExpect(content().string(org.hamcrest.Matchers.containsString("\"lastDonationDate\":null")));
    }

    @Test
    void createReturns201WithDonationJsonAndLocation() throws Exception {
        when(service.record(any(), any())).thenReturn(donation(false));
        mvc.perform(post("/api/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/donations/d1"))
                .andExpect(content().json("""
                        {"id":"d1","donorId":5,"siteId":2,"requestId":"demo-o-neg-charles-nicolle",
                         "appointmentId":null,"bloodGroup":"O-","quantity":1,"donatedAt":"2026-11-23T09:30:00Z",
                         "stockUpdated":false,"stockRetries":0,"notes":"ok","createdAt":"2026-11-23T09:30:00Z"}
                        """, true));
        verify(service).record(argThat(r -> r.donorId() == 5L && r.bloodGroup() == BloodGroup.O_NEG
                && r.quantity() == null && r.donatedAt() == null), eq("hospital"));
    }

    @Test
    void notEligibleIs409ProblemDetail() throws Exception {
        when(service.record(any(), any()))
                .thenThrow(new DonorNotEligibleException(6L, LocalDate.of(2026, 12, 29)));
        mvc.perform(post("/api/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY.replace("\"donorId\":5", "\"donorId\":6")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Donor not eligible"))
                .andExpect(jsonPath("$.detail").value("Donor 6 is not eligible until 2026-12-29"))
                .andExpect(jsonPath("$.nextEligibleDate").value("2026-12-29"));
    }

    @Test
    void invalidBodyIs400WithFieldErrors() throws Exception {
        mvc.perform(post("/api/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"donorId\":5,\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation failed"))
                .andExpect(jsonPath("$.errors.siteId").exists())
                .andExpect(jsonPath("$.errors.bloodGroup").exists())
                .andExpect(jsonPath("$.errors.quantity").exists());
        verifyNoInteractions(service);
    }

    @Test
    void unknownBloodGroupIs400() throws Exception {
        mvc.perform(post("/api/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(BODY.replace("\"O-\"", "\"Z+\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Bad request"));
    }

    @Test
    void unknownDonationIs404() throws Exception {
        when(service.getById("nope")).thenThrow(new DonationNotFoundException("nope"));
        mvc.perform(get("/api/donations/nope").with(as("donor")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Donation not found"))
                .andExpect(jsonPath("$.detail").value("Donation nope not found"));
    }

    @Test
    void searchParsesParameters() throws Exception {
        when(service.search(BloodGroup.O_POS, 2L, null, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), 100))
                .thenReturn(List.of(donation(true)));
        mvc.perform(get("/api/donations/search").with(as("hospital"))
                        .param("bloodGroup", "O ") // "O+" sent unencoded
                        .param("siteId", "2").param("from", "2026-01-01").param("to", "2026-12-31"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bloodGroup").value("O-"));
        mvc.perform(get("/api/donations/search").with(as("hospital")).param("from", "01/01/2026"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void statsJsonShape() throws Exception {
        Map<String, Long> byGroup = new LinkedHashMap<>();
        byGroup.put("O-", 4L);
        byGroup.put("A+", 8L);
        when(service.stats(2L)).thenReturn(new SiteStatsResponse(2L, 12, byGroup));
        mvc.perform(get("/api/donations/stats/site/2").with(as("admin")))
                .andExpect(status().isOk())
                .andExpect(content().json("{\"siteId\":2,\"total\":12,\"byBloodGroup\":{\"O-\":4,\"A+\":8}}", true));
    }
}
