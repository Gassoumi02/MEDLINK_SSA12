package com.medilink.matching.controller;

import com.medilink.matching.config.SecurityConfig;
import com.medilink.matching.dto.NotifiedResponse;
import com.medilink.matching.exception.MatchingPostponedException;
import com.medilink.matching.exception.NotFoundException;
import com.medilink.matching.exception.RequestNotMatchableException;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import com.medilink.matching.model.MatchedDonor;
import com.medilink.matching.security.AccessGuard;
import com.medilink.matching.security.OwnershipGuard;
import com.medilink.matching.client.UserClient;
import com.medilink.matching.client.UserDto;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.http.ResponseEntity;
import com.medilink.matching.service.MatchingService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static com.medilink.matching.model.BloodGroup.O_NEG;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(MatchingController.class)
@Import({SecurityConfig.class, AccessGuard.class, OwnershipGuard.class})
class MatchingControllerTest {

    static final String REQ = "demo-o-neg-charles-nicolle";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    MatchingService service;

    @MockitoBean
    JwtDecoder jwtDecoder;

    /** User GET /api/users/me for the ownership rule: the "donor" caller is MediLink user 5. */
    @MockitoBean
    UserClient userClient;

    @Autowired
    OwnershipGuard ownership;

    @BeforeEach
    void donorIsUserFive() {
        ownership.clearCache();
        when(userClient.me()).thenReturn(ResponseEntity.ok(new UserDto(5L, "kc-donor", "DONOR")));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "POST /api/matching/" + REQ,
            "GET /api/matching/" + REQ + "/donors",
            "GET /api/matching/donor/5/alerts",
            "PATCH /api/matching/donor/5/alerts/a1/read",
            "GET /api/matching/" + REQ + "/donors/5/notified"})
    void everyEndpointNeedsAToken(String call) throws Exception {
        mvc.perform(request(call)).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    @Test
    void donorCannotStartAMatching() throws Exception {
        mvc.perform(post("/api/matching/" + REQ).with(as("donor")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void sitesAndAdminCanStartAMatching(String role) throws Exception {
        when(service.match(REQ, 10)).thenReturn(result());
        mvc.perform(post("/api/matching/" + REQ).with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(REQ))
                .andExpect(jsonPath("$.bloodGroup").value("O-"))
                .andExpect(jsonPath("$.compatibleGroups[0]").value("O-"))
                .andExpect(jsonPath("$.donors[0].donorId").value(5))
                .andExpect(jsonPath("$.donors[0].distanceKm").value(1.75))
                .andExpect(jsonPath("$.alertsSent").value(1))
                .andExpect(jsonPath("$.warning").isEmpty());
    }

    @Test
    void limitIsPassedThrough() throws Exception {
        when(service.match(REQ, 3)).thenReturn(result());
        mvc.perform(post("/api/matching/" + REQ).param("limit", "3").with(as("hospital")))
                .andExpect(status().isOk());
        verify(service).match(REQ, 3);
    }

    @ParameterizedTest
    @ValueSource(strings = {"donor", "hospital", "pharmacy", "admin"})
    void everyAuthenticatedRoleCanRead(String role) throws Exception {
        when(service.getResult(REQ)).thenReturn(result());
        when(service.alerts(5L)).thenReturn(List.of(alert()));
        when(service.markRead(5L, "a1")).thenReturn(alert().markRead());
        when(service.notified(REQ, 5L)).thenReturn(new NotifiedResponse(REQ, 5L, true));

        mvc.perform(get("/api/matching/" + REQ + "/donors").with(as(role))).andExpect(status().isOk());
        mvc.perform(get("/api/matching/donor/5/alerts").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("a1"))
                .andExpect(jsonPath("$[0].siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$[0].read").value(false));
        mvc.perform(patch("/api/matching/donor/5/alerts/a1/read").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.read").value(true));
        mvc.perform(get("/api/matching/" + REQ + "/donors/5/notified").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requestId").value(REQ))
                .andExpect(jsonPath("$.donorId").value(5))
                .andExpect(jsonPath("$.notified").value(true));
    }

    @Test
    void keycloakRealmRolesAreMapped() throws Exception {
        when(service.match(REQ, 10)).thenReturn(result());
        mvc.perform(post("/api/matching/" + REQ).with(jwt()
                        .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("hospital"))))
                        .authorities(SecurityConfig::realmRoles)))
                .andExpect(status().isOk());
        mvc.perform(post("/api/matching/" + REQ).with(jwt()
                        .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("donor"))))
                        .authorities(SecurityConfig::realmRoles)))
                .andExpect(status().isForbidden());
    }

    @Test
    void errorsAreProblemDetails() throws Exception {
        when(service.match("down", 10)).thenThrow(new MatchingPostponedException("request"));
        when(service.match("closed", 10)).thenThrow(new RequestNotMatchableException("Request closed is FULFILLED"));
        when(service.match("missing", 10)).thenThrow(NotFoundException.request("missing"));
        when(service.match(any(), eq(0))).thenThrow(new IllegalArgumentException("limit must be between 1 and 100"));
        when(service.getResult("never")).thenThrow(NotFoundException.match("never"));

        mvc.perform(post("/api/matching/down").with(as("hospital")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Matching postponed"))
                .andExpect(jsonPath("$.detail").value("Matching postponed: request service unavailable"));
        mvc.perform(post("/api/matching/closed").with(as("hospital"))).andExpect(status().isConflict());
        mvc.perform(post("/api/matching/missing").with(as("hospital")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Request not found"));
        mvc.perform(post("/api/matching/x").param("limit", "0").with(as("hospital")))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/matching/x").param("limit", "abc").with(as("hospital")))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/matching/never/donors").with(as("donor")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Match not found"));
    }

    @Test
    void healthAndSwaggerArePublic() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotEqualTo(401));
    }

    // ---------- ownership: a donor reads / marks only his own alerts ----------

    @Test
    void donorCannotTouchAnotherDonorsAlerts() throws Exception {
        mvc.perform(get("/api/matching/donor/6/alerts").with(as("donor")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("Forbidden"))
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
        mvc.perform(patch("/api/matching/donor/6/alerts/a1/read").with(as("donor")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.detail").value("You can only act for your own donor profile"));
        verifyNoInteractions(service);
        verify(userClient, times(1)).me(); // cached per JWT sub
    }

    @Test
    void donorWithoutProfileIs403() throws Exception {
        when(userClient.me()).thenReturn(ResponseEntity.notFound().build());
        mvc.perform(get("/api/matching/donor/5/alerts").with(as("donor"))).andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void userDownIs503() throws Exception {
        when(userClient.me()).thenReturn(ResponseEntity.status(503).build());
        mvc.perform(get("/api/matching/donor/5/alerts").with(as("donor")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"))
                .andExpect(jsonPath("$.detail").value("User service unavailable"));
        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void sitesAndAdminAreNotOwnershipChecked(String role) throws Exception {
        when(service.alerts(6L)).thenReturn(List.of());
        when(service.markRead(6L, "a1")).thenReturn(alert().markRead());
        mvc.perform(get("/api/matching/donor/6/alerts").with(as(role))).andExpect(status().isOk());
        mvc.perform(patch("/api/matching/donor/6/alerts/a1/read").with(as(role))).andExpect(status().isOk());
        verifyNoInteractions(userClient);
    }

    private static MockHttpServletRequestBuilder request(String call) {
        String[] parts = call.split(" ");
        return switch (parts[0]) {
            case "POST" -> post(parts[1]);
            case "PATCH" -> patch(parts[1]);
            default -> get(parts[1]);
        };
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static MatchResult result() {
        return new MatchResult(REQ, O_NEG, List.of(O_NEG),
                List.of(new MatchedDonor(5L, "Amira", "Trabelsi", O_NEG, "Tunis", 1.75)), 1, null, Instant.now());
    }

    private static Alert alert() {
        return new Alert("a1", REQ, 5L, 2L, "Hôpital Charles Nicolle", O_NEG, "CRITICAL", 1.75, Instant.now(), false);
    }
}
