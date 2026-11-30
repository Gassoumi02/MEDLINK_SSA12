package com.medilink.request.controller;

import com.medilink.request.config.ClockConfig;
import com.medilink.request.config.SecurityConfig;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import com.medilink.request.repository.BloodRequestRepository;
import com.medilink.request.service.PublicNeedsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Real PublicNeedsService + SecurityConfig, only the repository is mocked. Fresh context = empty cache. */
@WebMvcTest(PublicNeedsController.class)
@Import({SecurityConfig.class, PublicNeedsService.class, ClockConfig.class})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class PublicNeedsControllerTest {

    private static final String URL = "/api/public/needs/summary";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    BloodRequestRepository repository;

    @MockitoBean
    JwtDecoder jwtDecoder;

    @Test
    void worksWithoutTokenAndReturnsTheSpecShape() throws Exception {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(
                need("demo-o-neg-charles-nicolle", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625,
                        BloodGroup.O_NEG, Urgency.CRITICAL, 4),
                need("demo-a-pos-abderrahmen-mami", 3L, "Hôpital Abderrahmen Mami", 36.8625, 10.1956,
                        BloodGroup.A_POS, Urgency.NORMAL, 2)));

        mvc.perform(get(URL))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header().string("Cache-Control", "max-age=10, public"))
                .andExpect(jsonPath("$.updatedAt").isString())
                .andExpect(jsonPath("$.openNeeds").value(2))
                .andExpect(jsonPath("$.byBloodGroup['O-']").value(1))
                .andExpect(jsonPath("$.byBloodGroup['A+']").value(1))
                .andExpect(jsonPath("$.hospitals.length()").value(2))
                .andExpect(jsonPath("$.hospitals[0].siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$.hospitals[0].latitude").value(36.8024))
                .andExpect(jsonPath("$.hospitals[0].longitude").value(10.1625))
                .andExpect(jsonPath("$.hospitals[0].needs[0].bloodGroup").value("O-"))
                .andExpect(jsonPath("$.hospitals[0].needs[0].urgency").value("CRITICAL"))
                .andExpect(jsonPath("$.hospitals[0].needs[0].units").value(4))
                .andExpect(jsonPath("$.hospitals[1].siteName").value("Hôpital Abderrahmen Mami"));
    }

    @Test
    void jsonIsAnonymised() throws Exception {
        BloodRequest r = need("demo-o-neg-charles-nicolle", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625,
                BloodGroup.O_NEG, Urgency.CRITICAL, 4);
        r.setNeededBy(Instant.parse("2026-11-30T08:00:00Z"));
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(r));

        String json = mvc.perform(get(URL)).andExpect(status().isOk())
                .andExpect(jsonPath("$.hospitals[0].id").doesNotExist())
                .andExpect(jsonPath("$.hospitals[0].siteId").doesNotExist())
                .andExpect(jsonPath("$.hospitals[0].needs[0].id").doesNotExist())
                .andExpect(jsonPath("$.hospitals[0].needs[0].notes").doesNotExist())
                .andReturn().getResponse().getContentAsString();

        assertThat(json)
                .doesNotContain("demo-o-neg-charles-nicolle")
                .doesNotContain("Hémorragie")
                .doesNotContainIgnoringCase("\"id\"")
                .doesNotContain("siteId")
                .doesNotContain("notes")
                .doesNotContain("neededBy")
                .doesNotContain("status")
                .doesNotContain("createdAt");
    }

    @Test
    void secondCallInsideTenSecondsDoesNotHitTheRepository() throws Exception {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of());

        mvc.perform(get(URL)).andExpect(status().isOk());
        mvc.perform(get(URL)).andExpect(status().isOk());

        verify(repository, times(1)).findByStatus(RequestStatus.OPEN);
    }

    @Test
    void requestEndpointsStillNeedAToken() throws Exception {
        mvc.perform(get("/api/requests/urgent")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/demo-o-neg-charles-nicolle")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/site/2")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/requests").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(repository);
    }

    @Test
    void publicPathIsReadOnly() throws Exception {
        mvc.perform(post(URL)).andExpect(status().isUnauthorized());
    }

    private static BloodRequest need(String id, Long siteId, String siteName, Double lat, Double lon,
                                     BloodGroup group, Urgency urgency, int units) {
        return BloodRequest.builder().id(id).siteId(siteId).siteName(siteName).latitude(lat).longitude(lon)
                .bloodGroup(group).urgency(urgency).quantity(units).status(RequestStatus.OPEN)
                .notes("Hémorragie post-partum").createdAt(Instant.now()).updatedAt(Instant.now()).build();
    }
}
