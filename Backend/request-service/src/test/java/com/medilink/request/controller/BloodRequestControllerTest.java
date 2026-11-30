package com.medilink.request.controller;

import com.medilink.request.config.SecurityConfig;
import com.medilink.request.dto.BloodRequestResponse;
import com.medilink.request.exception.InvalidStatusException;
import com.medilink.request.exception.RequestNotFoundException;
import com.medilink.request.exception.SiteNotFoundException;
import com.medilink.request.exception.UserServiceUnavailableException;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import com.medilink.request.security.AccessGuard;
import com.medilink.request.service.BloodRequestService;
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
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(BloodRequestController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class BloodRequestControllerTest {

    private static final String ID = "demo-o-neg-charles-nicolle";
    private static final String CREATE_JSON = """
            {"siteId":2,"bloodGroup":"O-","quantity":4,"urgency":"CRITICAL","notes":"urgent"}
            """;
    private static final String STATUS_JSON = "{\"status\":\"FULFILLED\"}";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    BloodRequestService service;

    @MockitoBean
    JwtDecoder jwtDecoder;

    // ---- 401 without token ----

    @Test
    void everyEndpointRequiresAToken() throws Exception {
        mvc.perform(post("/api/requests").contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/urgent")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/" + ID)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/requests/site/2")).andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/requests/" + ID + "/status").contentType(MediaType.APPLICATION_JSON)
                .content(STATUS_JSON)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/requests/" + ID + "/verify")).andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    @Test
    void swaggerAndHealthAreNotBlocked() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotIn(401, 403));
        mvc.perform(get("/actuator/health")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotIn(401, 403));
    }

    // ---- 403 for donors on write endpoints ----

    @Test
    void donorCannotCreateChangeStatusOrVerify() throws Exception {
        mvc.perform(post("/api/requests").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON))
                .andExpect(status().isForbidden());
        mvc.perform(patch("/api/requests/" + ID + "/status").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(STATUS_JSON))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/requests/" + ID + "/verify").with(as("donor")))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void tokenWithoutAnyRoleCannotCreate() throws Exception {
        mvc.perform(post("/api/requests").with(jwt())
                        .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON))
                .andExpect(status().isForbidden());
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void sitesAndAdminCanCreate(String role) throws Exception {
        when(service.create(any())).thenReturn(response(RequestStatus.OPEN));
        mvc.perform(post("/api/requests").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/requests/" + ID))
                .andExpect(jsonPath("$.id").value(ID))
                .andExpect(jsonPath("$.bloodGroup").value("O-"))
                .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void sitesAndAdminCanChangeStatusAndVerify(String role) throws Exception {
        when(service.updateStatus(ID, RequestStatus.FULFILLED)).thenReturn(response(RequestStatus.FULFILLED));
        when(service.verify(ID)).thenReturn(response(RequestStatus.OPEN));
        mvc.perform(patch("/api/requests/" + ID + "/status").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(STATUS_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FULFILLED"));
        mvc.perform(post("/api/requests/" + ID + "/verify").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OPEN"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"donor", "hospital", "pharmacy", "admin"})
    void anyAuthenticatedUserCanRead(String role) throws Exception {
        when(service.urgent()).thenReturn(List.of(response(RequestStatus.OPEN)));
        when(service.getById(ID)).thenReturn(response(RequestStatus.OPEN));
        when(service.bySite(2L)).thenReturn(List.of(response(RequestStatus.OPEN)));
        mvc.perform(get("/api/requests/urgent").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].urgency").value("CRITICAL"));
        mvc.perform(get("/api/requests/" + ID).with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$.latitude").value(36.8024))
                .andExpect(jsonPath("$.neededBy").isEmpty());
        mvc.perform(get("/api/requests/site/2").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].siteId").value(2));
    }

    @Test
    void keycloakRealmRolesAreMapped() throws Exception {
        when(service.verify(ID)).thenReturn(response(RequestStatus.OPEN));
        mvc.perform(post("/api/requests/" + ID + "/verify").with(jwt()
                        .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("pharmacy"))))
                        .authorities(SecurityConfig::realmRoles)))
                .andExpect(status().isOk());
    }

    // ---- errors as ProblemDetail ----

    @Test
    void unknownRequestIs404() throws Exception {
        when(service.getById("nope")).thenThrow(new RequestNotFoundException("nope"));
        mvc.perform(get("/api/requests/nope").with(as("donor")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Request not found"));
    }

    @Test
    void unknownSiteIs400() throws Exception {
        when(service.create(any())).thenThrow(new SiteNotFoundException(2L));
        mvc.perform(post("/api/requests").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Site 2 not found"));
    }

    @Test
    void invalidBodyIs400WithFieldErrors() throws Exception {
        mvc.perform(post("/api/requests").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.quantity").exists())
                .andExpect(jsonPath("$.errors.urgency").exists());
        verifyNoInteractions(service);
    }

    @Test
    void unknownBloodGroupIs400() throws Exception {
        mvc.perform(post("/api/requests").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(CREATE_JSON.replace("\"O-\"", "\"Z+\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Bad request"));
    }

    @Test
    void userServiceStillDownOnVerifyIs503() throws Exception {
        when(service.verify(ID)).thenThrow(new UserServiceUnavailableException("user service unavailable"));
        mvc.perform(post("/api/requests/" + ID + "/verify").with(as("hospital")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("User service unavailable"));
    }

    @Test
    void invalidTransitionIs409() throws Exception {
        when(service.updateStatus(eq(ID), any())).thenThrow(new InvalidStatusException("no position"));
        mvc.perform(patch("/api/requests/" + ID + "/status").with(as("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"OPEN\"}"))
                .andExpect(status().isConflict());
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static BloodRequestResponse response(RequestStatus status) {
        return new BloodRequestResponse(ID, 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, BloodGroup.O_NEG, 4,
                Urgency.CRITICAL, status, "urgent", null, Instant.now(), Instant.now());
    }
}
